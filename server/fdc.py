"""
FDC binary database loader.

Reads the same binary format as lib/fdc/binary.ts and lib/fdc/foodStore.ts:
- fdc-nutrients.bin: Header (magic + 3 uint32) + Int32 fdcIds + Uint8 dataTypes + Float32 matrix
- fdc-index.bin: UTF-8 JSON text index with names, categories, tokens
"""

import json
import math
import struct
from pathlib import Path
from typing import Any

MAGIC = b"HOSFDC01"
HEADER_BYTES = 24
FORMAT_VERSION = 1

NUTRIENT_COLUMNS = [
    "protein",
    "totalLipidFat",
    "totalFatNlea",
    "carbohydrateByDifference",
    "carbohydrateBySummation",
    "starch",
    "sugarsTotal",
    "totalSugars",
    "fiberTotalDietary",
    "water",
    "fattyAcidsTotalSaturated",
    "fattyAcidsTotalMonounsaturated",
    "fattyAcidsTotalPolyunsaturated",
    "fattyAcidsTotalTrans",
    "cholesterol",
    "leucine",
    "isoleucine",
    "valine",
    "tryptophan",
    "vitaminARae",
    "vitaminAIu",
    "vitaminB12",
    "vitaminCTotalAscorbicAcid",
    "vitaminDD2D3",
    "vitaminDD2D3InternationalUnits",
    "vitaminEAlphaTocopherol",
    "vitaminKPhylloquinone",
    "folateTotal",
    "folateDfe",
    "sodiumNa",
    "potassiumK",
    "magnesiumMg",
    "calciumCa",
    "ironFe",
    "zincZn",
    "caffeine",
    "alcoholEthyl",
]

NUTRIENT_COLUMN_COUNT = len(NUTRIENT_COLUMNS)

STOP_WORDS = {
    "and", "or", "with", "without", "in", "of", "from", "the",
    "a", "an", "all", "types", "type", "ns", "nfs", "includes",
    "varieties", "commercially", "prepared",
}


def tokenize(text: str) -> list[str]:
    import re
    lowered = text.lower()
    cleaned = re.sub(r"[^a-z0-9 ]", " ", lowered)
    return [t for t in cleaned.split() if len(t) > 1 and t not in STOP_WORDS]


def _align4(value: int) -> int:
    return (value + 3) & ~3


class FdcDatabase:
    def __init__(self, assets_dir: str):
        self._assets_dir = Path(assets_dir)
        self._loaded = False
        self._food_count = 0
        self._nutrient_count = 0
        self._fdc_ids: list[int] = []
        self._nutrients: list[float] = []
        self._names: list[str] = []
        self._categories: list[str] = []
        self._category_ids: list[int] = []
        self._tokens: dict[str, list[int]] = {}
        self._row_by_fdc_id: dict[int, int] = {}
        self._sorted_tokens: list[str] = []

    def load(self) -> None:
        if self._loaded:
            return
        self._load_nutrients()
        self._load_index()
        self._row_by_fdc_id = {fdc_id: row for row, fdc_id in enumerate(self._fdc_ids)}
        self._sorted_tokens = sorted(self._tokens.keys())
        self._loaded = True

    def _load_nutrients(self) -> None:
        path = self._assets_dir / "fdc-nutrients.bin"
        data = path.read_bytes()

        if len(data) < HEADER_BYTES:
            raise ValueError("FDC nutrients file is truncated")

        magic = data[:8]
        if magic != MAGIC:
            raise ValueError(f"Bad magic: {magic!r}")

        fmt_version = struct.unpack_from("<I", data, 8)[0]
        if fmt_version != FORMAT_VERSION:
            raise ValueError(f"Format version {fmt_version}, expected {FORMAT_VERSION}")

        self._food_count = struct.unpack_from("<I", data, 12)[0]
        self._nutrient_count = struct.unpack_from("<I", data, 16)[0]

        if self._nutrient_count != NUTRIENT_COLUMN_COUNT:
            raise ValueError(
                f"Nutrient count {self._nutrient_count}, expected {NUTRIENT_COLUMN_COUNT}"
            )

        fdc_ids_offset = HEADER_BYTES
        data_types_offset = fdc_ids_offset + self._food_count * 4
        nutrients_offset = _align4(data_types_offset + self._food_count)

        self._fdc_ids = list(
            struct.unpack_from(f"<{self._food_count}i", data, fdc_ids_offset)
        )

        nutrient_count_total = self._food_count * self._nutrient_count
        self._nutrients = list(
            struct.unpack_from(f"<{nutrient_count_total}f", data, nutrients_offset)
        )

    def _load_index(self) -> None:
        path = self._assets_dir / "fdc-index.bin"
        text = path.read_text(encoding="utf-8")
        index = json.loads(text)
        self._names = index["names"]
        self._categories = index["categories"]
        self._category_ids = index["categoryIds"]
        self._tokens = index["tokens"]

    def _read_nutrient_row(self, row: int) -> dict[str, float]:
        base = row * self._nutrient_count
        result: dict[str, float] = {}
        for col in range(self._nutrient_count):
            value = self._nutrients[base + col]
            if not math.isnan(value):
                result[NUTRIENT_COLUMNS[col]] = value
        return result

    def _derive_macros(self, nutrients: dict[str, float]) -> dict[str, float]:
        protein = nutrients.get("protein", 0.0)
        fat = nutrients.get("totalLipidFat", nutrients.get("totalFatNlea", 0.0))

        carbs = nutrients.get("carbohydrateByDifference")
        if carbs is None:
            carbs = nutrients.get("carbohydrateBySummation")
        if carbs is None:
            sugar = nutrients.get("sugarsTotal", nutrients.get("totalSugars", 0.0))
            starch = nutrients.get("starch", 0.0)
            fiber = nutrients.get("fiberTotalDietary", 0.0)
            carbs = max(0.0, sugar + starch + fiber)

        return {
            "protein": max(0.0, protein),
            "fat": max(0.0, fat),
            "carbs": max(0.0, carbs),
        }

    def _build_nutrients_response(self, raw: dict[str, float]) -> dict[str, Any]:
        def g(key: str) -> float:
            return raw.get(key, 0.0)

        return {
            "carbs": {
                "total": g("carbohydrateByDifference") or g("carbohydrateBySummation"),
                "net": max(0.0, (g("carbohydrateByDifference") or g("carbohydrateBySummation")) - g("fiberTotalDietary")),
                "fiber": g("fiberTotalDietary"),
                "sugar": g("sugarsTotal") or g("totalSugars"),
            },
            "fats": {
                "total": g("totalLipidFat") or g("totalFatNlea"),
                "saturated": g("fattyAcidsTotalSaturated"),
                "monounsaturated": g("fattyAcidsTotalMonounsaturated"),
                "polyunsaturated": g("fattyAcidsTotalPolyunsaturated"),
                "trans": g("fattyAcidsTotalTrans"),
                "cholesterol": g("cholesterol"),
            },
            "protein": {
                "total": g("protein"),
                "leucine": g("leucine"),
                "isoleucine": g("isoleucine"),
                "valine": g("valine"),
                "tryptophan": g("tryptophan"),
            },
            "vitamins": {
                "a": g("vitaminARae") or g("vitaminAIu"),
                "b12": g("vitaminB12"),
                "b9": g("folateTotal") or g("folateDfe"),
                "c": g("vitaminCTotalAscorbicAcid"),
                "d": g("vitaminDD2D3") or g("vitaminDD2D3InternationalUnits"),
                "e": g("vitaminEAlphaTocopherol"),
                "k": g("vitaminKPhylloquinone"),
            },
            "minerals": {
                "sodium": g("sodiumNa"),
                "potassium": g("potassiumK"),
                "magnesium": g("magnesiumMg"),
                "calcium": g("calciumCa"),
                "iron": g("ironFe"),
                "zinc": g("zincZn"),
            },
            "other": {
                "water": g("water"),
                "caffeine": g("caffeine"),
                "alcohol": g("alcoholEthyl"),
            },
        }

    def _lower_bound(self, value: str) -> int:
        low, high = 0, len(self._sorted_tokens)
        while low < high:
            mid = (low + high) // 2
            if self._sorted_tokens[mid] < value:
                low = mid + 1
            else:
                high = mid
        return low

    def _matching_postings(self, query_token: str) -> list[list[int]]:
        postings: list[list[int]] = []

        start = self._lower_bound(query_token)
        while start < len(self._sorted_tokens):
            token = self._sorted_tokens[start]
            if not token.startswith(query_token):
                break
            postings.append(self._tokens[token])
            start += 1

        for length in range(2, len(query_token)):
            prefix = query_token[:length]
            if prefix in self._tokens:
                postings.append(self._tokens[prefix])

        return postings

    def search(self, query: str, limit: int = 10) -> list[dict[str, Any]]:
        self.load()
        query_tokens = tokenize(query)
        if not query_tokens:
            return []

        hits: dict[int, int] = {}
        for qt in query_tokens:
            seen: set[int] = set()
            for posting in self._matching_postings(qt):
                for row in posting:
                    if row not in seen:
                        seen.add(row)
                        hits[row] = hits.get(row, 0) + 1

        if not hits:
            return []

        ranked = sorted(hits.items(), key=lambda x: x[1], reverse=True)
        results: list[dict[str, Any]] = []
        for row, _ in ranked[:limit]:
            raw = self._read_nutrient_row(row)
            macros = self._derive_macros(raw)
            results.append({
                "name": self._names[row],
                "macroNutrientsPer100g": macros,
                "nutrients": self._build_nutrients_response(raw),
            })

        return results

    def get_by_name(self, query: str) -> dict[str, Any] | None:
        results = self.search(query, limit=1)
        return results[0] if results else None
