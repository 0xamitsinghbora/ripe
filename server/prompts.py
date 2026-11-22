"""Gemma prompts for food identification, diet plans, workouts, and health recommendations."""

FOOD_IDENTIFY_PROMPT = """You are a food identification expert. Look at this photo carefully and identify the food item shown.

Consider all cuisines including Indian, Asian, Mediterranean, Mexican, American, and regional dishes.
Identify specific preparations (grilled, fried, steamed, raw, etc).
If multiple food items are visible, identify the primary/main item.

Respond with ONLY a valid JSON object, no other text:
{
  "name": "specific food name",
  "protein_per_100g": number,
  "fat_per_100g": number,
  "carbs_per_100g": number,
  "confidence": number between 0.0 and 1.0
}

Be precise with macronutrient estimates per 100g. Use your knowledge of food composition.
For confidence: 0.9+ if clearly identifiable, 0.7-0.9 if fairly certain, below 0.7 if uncertain."""


FOOD_NUTRIENTS_PROMPT = """You are a nutrition expert. Given the food name below, provide accurate macronutrient values per 100g.

Food: {query}

Respond with ONLY a valid JSON object, no other text:
{{
  "name": "{query}",
  "protein_per_100g": number,
  "fat_per_100g": number,
  "carbs_per_100g": number
}}

Use accurate nutritional data. Consider the specific preparation method if mentioned."""


def diet_plan_prompt(
    profile: dict,
    target_calories: int,
    meals_per_day: int,
    dietary_preference: str | None = None,
    allergies: list[str] | None = None,
    monthly_budget: str | None = None,
    currency_symbol: str | None = None,
    is_indian_region: bool | None = None,
    target_macros: dict | None = None,
    goal: str | None = None,
    excluded_foods: list[str] | None = None,
    preferred_foods: list[str] | None = None,
):
    exclusions = f"\nExcluded foods: {', '.join(excluded_foods)}" if excluded_foods else ""
    preferences = f"\nPreferred foods: {', '.join(preferred_foods)}" if preferred_foods else ""

    effective_diet = dietary_preference or profile.get("dietaryPreference", "")
    dietary_note = f"\n- Dietary preference: {effective_diet} (STRICT)" if effective_diet and effective_diet != "none" else ""

    allergies_list = allergies or profile.get("allergies", [])
    allergies_note = (
        f"\n- STRICT ALLERGIES / RESTRICTIONS: Completely exclude {', '.join(allergies_list)} and any ingredients derived from them."
        if allergies_list
        else ""
    )

    budget_val = monthly_budget or profile.get("monthlyBudget", "")
    budget_note = f"\n- Monthly Grocery Budget: {budget_val} (Select ingredient sources and recipes that strictly adhere to this grocery budget)" if budget_val else ""

    effective_goal = goal or profile.get("goal", "maintain")
    goal_descriptions = {
        "lose": "FAT LOSS & CUTTING (Prioritize high protein to protect lean muscle mass in a caloric deficit, moderate fats, and high-fiber complex carbohydrates).",
        "gain": "MUSCLE GAIN & BULKING (Hypertrophy-focused: High protein for muscle protein synthesis, ample complex carbs to fuel heavy training and anabolic recovery, and healthy calorie-dense fats).",
        "maintain": "BODY RECOMPOSITION & MAINTENANCE (Balanced macros to optimize energy, athletic performance, and steady body composition).",
    }
    goal_desc = goal_descriptions.get(effective_goal, "BALANCED NUTRITION & HEALTH")

    body_goal = profile.get("bodyGoal", "")
    body_goal_note = f"\n- Physique aesthetic goal: {body_goal.replace('_', ' ')}" if body_goal else ""

    curr_sym = currency_symbol or ("₹" if is_indian_region is not False else "$")

    regional_cuisine_note = ""
    if is_indian_region is not False:
        regional_cuisine_note = (
            "\n- REGIONAL CUISINE (INDIA): Prioritize authentic, nutritious Indian staples and dishes "
            "(e.g., Dal Tadka, Toor/Moong Dal, Whole Wheat Roti/Phulka, Steamed Brown/Basmati Rice, "
            "Low-Fat Paneer Bhurji, Soya Chunks Masala, Poha, Besan Chilla, Rajma Masala, Chole/Chana Masala, "
            "Boiled Eggs / Egg Bhurji, Homestyle Chicken Curry, Fresh Curd/Dahi, Kachumber Salad, seasonal Sabzi, "
            "Roasted Makhana, Spiced Chaas) that are readily accessible in local Indian grocery markets."
        )

    # Compute target macros display
    macros_spec = ""
    if target_macros:
        p_val = target_macros.get("protein", round((target_calories * 0.3) / 4))
        f_val = target_macros.get("fat", round((target_calories * 0.25) / 9))
        c_val = target_macros.get("carbs", round((target_calories * 0.45) / 4))
        macros_spec = f"""
- MACRONUTRIENT TARGETS AS PER GOAL (STRICT):
  * Daily Protein Target: {p_val}g (~{round(p_val * 4 / target_calories * 100)}% of calories) [CRITICAL FOR {effective_goal.upper()}]
  * Daily Fat Target: {f_val}g (~{round(f_val * 9 / target_calories * 100)}% of calories)
  * Daily Carbohydrates Target: {c_val}g (~{round(c_val * 4 / target_calories * 100)}% of calories)"""
    else:
        macros_spec = f"""
- MACRONUTRIENT TARGETS AS PER GOAL:
  * Optimize macros specifically for {effective_goal.upper()} goal."""

    return f"""You are a certified sports nutritionist. Create a detailed daily meal plan that strictly follows the user's macronutrient targets as per their goal.

User profile:
- Primary Fitness Goal: {effective_goal.upper()} — {goal_desc}{body_goal_note}
- Sex: {profile.get('sex', 'unknown')}
- Activity level: {profile.get('activityLevel', 'moderately_active')}{dietary_note}{allergies_note}{budget_note}{regional_cuisine_note}

Requirements:
- Target daily energy: {target_calories} kcal/day{macros_spec}
- Number of meals: {meals_per_day}{exclusions}{preferences}
- Currency for costs: {curr_sym}

Respond with ONLY a valid JSON object matching this exact structure:
{{
  "meals": [
    {{
      "name": "meal name (e.g. High-Protein Desi Breakfast)",
      "mealType": "breakfast",
      "foods": [
        {{
          "name": "food item name",
          "grams": number,
          "macros": {{"protein": number, "fat": number, "carbs": number}}
        }}
      ],
      "totalCalories": number,
      "estimatedCost": "{curr_sym}XX"
    }}
  ],
  "totalCalories": number,
  "totalMacros": {{"protein": number, "fat": number, "carbs": number}},
  "notes": "brief notes on how this plan optimizes nutrition for the {effective_goal} goal",
  "budgetAnalysis": {{
    "estimatedMonthlyTotal": "~{curr_sym}XXXX / mo",
    "budgetTier": "string",
    "costSavingTips": ["tip 1", "tip 2", "tip 3"]
  }}
}}

Ensure:
- The sum of macros across all meals strictly satisfies the user's goal targets:
  * Total protein must closely match the goal protein target
  * Total fat must closely match the goal fat target
  * Total carbs must closely match the goal carbs target
  * Total calories must equal approximately {target_calories} kcal
- Include nutrient-dense, localized ingredients tailored to the budget
- Each meal item has realistic gram portion sizes
- All estimated costs are formatted with {curr_sym}"""


def workout_plan_prompt(
    fitness_level: str,
    goal: str,
    days_per_week: int,
    available_equipment: list[str],
    session_duration_minutes: int | None = None,
) -> str:
    duration = f"\n- Session duration: {session_duration_minutes} minutes" if session_duration_minutes else ""
    equipment = ", ".join(available_equipment) if available_equipment else "bodyweight only"

    return f"""You are a certified personal trainer. Create a weekly workout plan.

Client profile:
- Fitness level: {fitness_level}
- Goal: {goal}
- Training days per week: {days_per_week}
- Available equipment: {equipment}{duration}

Respond with ONLY a valid JSON object matching this exact structure:
{{
  "days": [
    {{
      "name": "Day 1 - descriptive name",
      "focus": "muscle group or training focus",
      "exercises": [
        {{
          "name": "exercise name",
          "sets": number,
          "reps": "rep range or duration (e.g. '8-12' or '30s')",
          "restSeconds": number,
          "notes": "optional form cues or modifications"
        }}
      ]
    }}
  ],
  "notes": "optional general program notes"
}}

Ensure:
- Number of days matches {days_per_week}
- Exercises are appropriate for {fitness_level} level
- Progressive overload principle is considered
- Rest days are implied between training days
- Include warm-up movements where appropriate
- Compound movements before isolation exercises"""


def health_recommendations_prompt(context: dict) -> str:
    profile = context.get("profile", {})
    recent_calories = context.get("recentCalories", [])
    recent_workouts = context.get("recentWorkouts")
    sleep_hours = context.get("sleepHours")
    water_intake_ml = context.get("waterIntakeMl")

    cal_info = f"\n- Recent daily calorie intake: {recent_calories}" if recent_calories else ""
    workout_info = f"\n- Workouts in past week: {recent_workouts}" if recent_workouts is not None else ""
    sleep_info = f"\n- Average sleep: {sleep_hours} hours" if sleep_hours is not None else ""
    water_info = f"\n- Daily water intake: {water_intake_ml} ml" if water_intake_ml is not None else ""

    return f"""You are a health and wellness advisor. Provide personalized health recommendations.

User context:
- Sex: {profile.get('sex', 'unknown')}
- Activity level: {profile.get('activityLevel', 'moderately_active')}
- Goal: {profile.get('goal', 'maintain')}{cal_info}{workout_info}{sleep_info}{water_info}

Respond with ONLY a valid JSON array of recommendations:
[
  {{
    "category": "nutrition" | "exercise" | "recovery" | "hydration" | "general",
    "title": "short actionable title",
    "body": "detailed recommendation (2-3 sentences)",
    "priority": "low" | "medium" | "high"
  }}
]

Provide 3-5 recommendations that are:
- Specific and actionable
- Based on the provided context
- Prioritized by importance
- Covering different aspects of health where data is available"""
