"""
Converts the Indian food sources into the CSVs `build.ts` reads.

Run only when updating the sources (from server/):
    python scripts/india-foods/extract.py <indb_dir> <ifct_compositions_csv>

- <indb_dir>: the INDB repository's spreadsheets
  (https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-): INDB.xlsx,
  recipes.xlsx, UK_fct.xlsx, US_fct.xlsx.
- <ifct_compositions_csv>: IFCT 2017 compositions (index.csv of the npm package
  @ifct2017/compositions), all amounts in grams per 100 g edible portion.
"""

import csv
import shutil
import sys
from pathlib import Path

import openpyxl

OUT = Path(__file__).parent / "sources"


def xlsx_to_csv(src: Path, dest: Path) -> None:
    sheet = openpyxl.load_workbook(src, read_only=True, data_only=True).worksheets[0]
    with dest.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        for row in sheet.iter_rows(values_only=True):
            if all(cell is None for cell in row):
                continue
            writer.writerow(["" if cell is None else cell for cell in row])


def main() -> None:
    indb_dir, ifct_csv = Path(sys.argv[1]), Path(sys.argv[2])
    OUT.mkdir(exist_ok=True)
    for name in ["INDB", "recipes", "UK_fct", "US_fct"]:
        xlsx_to_csv(indb_dir / f"{name}.xlsx", OUT / f"indb_{name.lower()}.csv")
    shutil.copyfile(ifct_csv, OUT / "ifct2017_compositions.csv")


if __name__ == "__main__":
    main()
