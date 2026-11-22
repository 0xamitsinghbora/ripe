"""Flow — FastAPI backend server."""

import json
import os
import re
import tempfile
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Any

import ollama
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from pydantic import BaseModel

from auth import APIKeyMiddleware
from fdc import FdcDatabase
from prompts import (
    FOOD_IDENTIFY_PROMPT,
    FOOD_NUTRIENTS_PROMPT,
    diet_plan_prompt,
    health_recommendations_prompt,
    workout_plan_prompt,
)

load_dotenv()

OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "gemma3:4b")
FDC_ASSETS_DIR = os.getenv("FDC_ASSETS_DIR", str(Path(__file__).parent.parent / "assets" / "food"))
UPLOADS_DIR = Path(__file__).parent / "uploads"
UPLOADS_DIR.mkdir(exist_ok=True)

fdc_db = FdcDatabase(FDC_ASSETS_DIR)


@asynccontextmanager
async def lifespan(app: FastAPI):
    fdc_db.load()
    yield


app = FastAPI(title="Flow API", version="1.0.0", lifespan=lifespan)
app.add_middleware(APIKeyMiddleware)


def get_ollama_client() -> ollama.Client:
    return ollama.Client(host=OLLAMA_HOST)


def parse_json_response(text: str) -> Any:
    text = text.strip()
    # Strip markdown code blocks anywhere in text
    if "```json" in text:
        parts = text.split("```json", 1)[1].split("```", 1)
        text = parts[0].strip()
    elif "```" in text:
        parts = text.split("```", 1)[1].split("```", 1)
        text = parts[0].strip()

    # Extract outermost JSON object {...} or array [...]
    first_brace = text.find("{")
    first_bracket = text.find("[")

    if first_brace != -1 and (first_bracket == -1 or first_brace < first_bracket):
        last_brace = text.rfind("}")
        if last_brace != -1:
            text = text[first_brace : last_brace + 1]
    elif first_bracket != -1:
        last_bracket = text.rfind("]")
        if last_bracket != -1:
            text = text[first_bracket : last_bracket + 1]

    # First attempt: standard json.loads
    try:
        return json.loads(text)
    except Exception:
        pass

    # Second attempt: remove trailing commas before } or ]
    try:
        cleaned = re.sub(r",\s*([\]}])", r"\1", text)
        return json.loads(cleaned)
    except Exception:
        pass

    # Third attempt: fix common quote escaping or unquoted keys
    try:
        cleaned = re.sub(r"([{,]\s*)([a-zA-Z0-9_]+)\s*:", r'\1"\2":', text)
        cleaned = re.sub(r",\s*([\]}])", r"\1", cleaned)
        return json.loads(cleaned)
    except Exception as e:
        print(f"[ERROR] Failed to parse model JSON: {e}\nRaw output was:\n{text}")
        raise e


# --- Food Identification ---


@app.post("/api/food/identify")
async def identify_food(photo: UploadFile = File(...)):
    if not photo.content_type or not photo.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    contents = await photo.read()

    saved_path = UPLOADS_DIR / f"{datetime.now().strftime('%Y%m%d_%H%M%S')}.jpg"
    saved_path.write_bytes(contents)

    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
        tmp.write(contents)
        tmp_path = tmp.name

    try:
        client = get_ollama_client()
        response = client.chat(
            model=OLLAMA_MODEL,
            messages=[
                {
                    "role": "user",
                    "content": FOOD_IDENTIFY_PROMPT,
                    "images": [tmp_path],
                }
            ],
            format="json",
        )
    finally:
        os.unlink(tmp_path)

    try:
        result = parse_json_response(response.message.content)
    except (json.JSONDecodeError, AttributeError) as e:
        raise HTTPException(status_code=502, detail=f"Model returned invalid JSON: {e}")

    name = result.get("name", "Unknown food")
    protein = float(result.get("protein_per_100g", 0))
    fat = float(result.get("fat_per_100g", 0))
    carbs = float(result.get("carbs_per_100g", 0))
    confidence = float(result.get("confidence", 0.5))

    return {
        "name": name,
        "macroNutrientsPer100g": {
            "protein": protein,
            "fat": fat,
            "carbs": carbs,
        },
        "nutrients": _estimated_nutrients(protein, fat, carbs),
        "confidence": confidence,
    }


def _estimated_nutrients(protein: float, fat: float, carbs: float) -> dict[str, Any]:
    return {
        "carbs": {
            "total": carbs,
            "net": carbs,
            "fiber": 0.0,
            "sugar": 0.0,
        },
        "fats": {
            "total": fat,
            "saturated": 0.0,
            "monounsaturated": 0.0,
            "polyunsaturated": 0.0,
            "trans": 0.0,
            "cholesterol": 0.0,
        },
        "protein": {
            "total": protein,
            "leucine": 0.0,
            "isoleucine": 0.0,
            "valine": 0.0,
            "tryptophan": 0.0,
        },
        "vitamins": {
            "a": 0.0,
            "b12": 0.0,
            "b9": 0.0,
            "c": 0.0,
            "d": 0.0,
            "e": 0.0,
            "k": 0.0,
        },
        "minerals": {
            "sodium": 0.0,
            "potassium": 0.0,
            "magnesium": 0.0,
            "calcium": 0.0,
            "iron": 0.0,
            "zinc": 0.0,
        },
        "other": {
            "water": 0.0,
            "caffeine": 0.0,
            "alcohol": 0.0,
        },
    }


# --- Food Nutrients ---


class NutrientQuery(BaseModel):
    query: str


@app.post("/api/food/nutrients")
async def food_nutrients(body: NutrientQuery):
    result = fdc_db.get_by_name(body.query)

    if result:
        return result

    client = get_ollama_client()
    prompt = FOOD_NUTRIENTS_PROMPT.format(query=body.query)

    response = client.chat(
        model=OLLAMA_MODEL,
        messages=[{"role": "user", "content": prompt}],
        format="json",
    )

    try:
        parsed = parse_json_response(response.message.content)
    except (json.JSONDecodeError, AttributeError) as e:
        raise HTTPException(status_code=502, detail=f"Model returned invalid JSON: {e}")

    protein = float(parsed.get("protein_per_100g", 0))
    fat = float(parsed.get("fat_per_100g", 0))
    carbs = float(parsed.get("carbs_per_100g", 0))

    return {
        "name": parsed.get("name", body.query),
        "macroNutrientsPer100g": {
            "protein": protein,
            "fat": fat,
            "carbs": carbs,
        },
        "nutrients": _estimated_nutrients(protein, fat, carbs),
    }


# --- Diet Plan ---


class DietPlanRequest(BaseModel):
    profile: dict[str, Any]
    targetCalories: int
    mealsPerDay: int
    dietaryPreference: str | None = None
    allergies: list[str] | None = None
    monthlyBudget: str | None = None
    currencySymbol: str | None = None
    isIndianRegion: bool | None = None
    targetMacros: dict[str, Any] | None = None
    goal: str | None = None
    excludedFoods: list[str] | None = None
    preferredFoods: list[str] | None = None


@app.post("/api/plans/diet")
async def generate_diet_plan(body: DietPlanRequest):
    prompt = diet_plan_prompt(
        profile=body.profile,
        target_calories=body.targetCalories,
        meals_per_day=body.mealsPerDay,
        dietary_preference=body.dietaryPreference,
        allergies=body.allergies,
        monthly_budget=body.monthlyBudget,
        currency_symbol=body.currencySymbol,
        is_indian_region=body.isIndianRegion,
        target_macros=body.targetMacros,
        goal=body.goal,
        excluded_foods=body.excludedFoods,
        preferred_foods=body.preferredFoods,
    )

    client = get_ollama_client()
    try:
        response = client.chat(
            model=OLLAMA_MODEL,
            messages=[{"role": "user", "content": prompt}],
            format="json",
        )
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Ollama AI service error: {e}")

    try:
        result = parse_json_response(response.message.content)
    except (json.JSONDecodeError, AttributeError) as e:
        raise HTTPException(status_code=502, detail=f"Model returned invalid JSON: {e}")

    if isinstance(result, dict) and "meals" in result:
        total_p = 0.0
        total_f = 0.0
        total_c = 0.0
        for m in result.get("meals", []):
            m_p = 0.0
            m_f = 0.0
            m_c = 0.0
            for f in m.get("foods", []):
                macros = f.get("macros") or {}
                m_p += float(macros.get("protein", 0.0))
                m_f += float(macros.get("fat", 0.0))
                m_c += float(macros.get("carbs", 0.0))
            if not m.get("totalMacros"):
                m["totalMacros"] = {
                    "protein": round(m_p, 1),
                    "fat": round(m_f, 1),
                    "carbs": round(m_c, 1),
                }
            total_p += m_p
            total_f += m_f
            total_c += m_c
        if not result.get("totalMacros"):
            result["totalMacros"] = {
                "protein": round(total_p, 1),
                "fat": round(total_f, 1),
                "carbs": round(total_c, 1),
            }

    return result


# --- Workout Plan ---


class WorkoutPlanRequest(BaseModel):
    fitnessLevel: str
    goal: str
    daysPerWeek: int
    availableEquipment: list[str]
    sessionDurationMinutes: int | None = None


@app.post("/api/plans/workout")
async def generate_workout_plan(body: WorkoutPlanRequest):
    prompt = workout_plan_prompt(
        fitness_level=body.fitnessLevel,
        goal=body.goal,
        days_per_week=body.daysPerWeek,
        available_equipment=body.availableEquipment,
        session_duration_minutes=body.sessionDurationMinutes,
    )

    client = get_ollama_client()
    response = client.chat(
        model=OLLAMA_MODEL,
        messages=[{"role": "user", "content": prompt}],
        format="json",
    )

    try:
        result = parse_json_response(response.message.content)
    except (json.JSONDecodeError, AttributeError) as e:
        raise HTTPException(status_code=502, detail=f"Model returned invalid JSON: {e}")

    return result


# --- Health Recommendations ---


class HealthContextRequest(BaseModel):
    profile: dict[str, Any]
    recentCalories: list[int] | None = None
    recentWorkouts: int | None = None
    sleepHours: float | None = None
    waterIntakeMl: float | None = None


@app.post("/api/health/recommendations")
async def get_health_recommendations(body: HealthContextRequest):
    prompt = health_recommendations_prompt(body.model_dump(exclude_none=True))

    client = get_ollama_client()
    response = client.chat(
        model=OLLAMA_MODEL,
        messages=[{"role": "user", "content": prompt}],
        format="json",
    )

    try:
        result = parse_json_response(response.message.content)
    except (json.JSONDecodeError, AttributeError) as e:
        raise HTTPException(status_code=502, detail=f"Model returned invalid JSON: {e}")

    if not isinstance(result, list):
        raise HTTPException(status_code=502, detail="Model did not return an array")

    return result


# --- Health Check ---


@app.get("/health")
async def health_check():
    return {"status": "ok", "model": OLLAMA_MODEL}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
