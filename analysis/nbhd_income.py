"""Neighbourhood median household income for the KSI coverage model (D-150).

Reads two City of Toronto Open Data files (Open Government Licence - Toronto) from
data/external/toronto/ and writes the committed reference table analysis/nbhd_income.csv:

  nbhd_2021_census_profile_full_158model.xlsx   Neighbourhood Profiles, 2021 census
  neighbourhoods-4326.csv                       Neighbourhoods boundary table (number, name)

The profile's names are spelled differently from the KSI names for seven neighbourhoods, so
the join is on the neighbourhood number and the name comes from the boundary table.

    python -m analysis.nbhd_income
"""

import hashlib
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "external" / "toronto"
PROFILE = SRC / "nbhd_2021_census_profile_full_158model.xlsx"
BOUNDARIES = SRC / "neighbourhoods-4326.csv"
OUT = ROOT / "analysis" / "nbhd_income.csv"
BASE = "https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/"
URLS = {
    PROFILE: BASE + "6e19a90f-971c-46b3-852c-0c48c436d1fc/resource/"
    "19d4a806-7385-4889-acf2-256f1e079060/download/" + PROFILE.name,
    BOUNDARIES: BASE + "fc443770-ef0a-4025-9c2c-2cb558bfab00/resource/"
    "7f7dc9c5-42bb-446e-ad79-dd4dd792c9db/download/" + BOUNDARIES.name,
}
SHEET = "hd2021_census_profile"
NAME, NUMBER = "Neighbourhood Name", "Neighbourhood Number"
INCOME = "Median total income of household in 2020 ($)"
N = 158
SOURCE = "City of Toronto Neighbourhood Profiles, 2021 census (Open Government Licence - Toronto)"

M = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
REL = "{http://schemas.openxmlformats.org/package/2006/relationships}"


def _text(node) -> str:
    return "".join(t.text or "" for t in node.iter(f"{M}t"))


def sheet_rows(path, sheet: str) -> list[tuple[str, dict[str, str]]]:
    """(label in column A, {column letters: value}) for each row whose column A has text.

    A sheet leaves out empty cells, so a cell's column comes from its reference ("C5"),
    never from its position in the row. Labels can repeat (the census nests them)."""
    with zipfile.ZipFile(path) as z:
        book = ET.fromstring(z.read("xl/workbook.xml"))
        rid = {s.get("name"): s.get(f"{R}id") for s in book.iter(f"{M}sheet")}.get(sheet)
        if rid is None:
            raise ValueError(f"no sheet named {sheet}")
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        target = {r.get("Id"): r.get("Target") for r in rels.iter(f"{REL}Relationship")}[rid]
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            strings = ET.fromstring(z.read("xl/sharedStrings.xml"))
            shared = [_text(si) for si in strings.iter(f"{M}si")]
        root = ET.fromstring(z.read("xl/" + target.removeprefix("/xl/")))
    rows = []
    for row in root.iter(f"{M}row"):
        cells = {}
        for c in row.iter(f"{M}c"):
            col = re.match(r"[A-Z]+", c.get("r")).group()
            v = c.find(f"{M}v")
            if c.get("t") == "s":
                cells[col] = shared[int(v.text)]
            elif c.get("t") == "inlineStr":
                cells[col] = _text(c)
            elif v is not None and v.text is not None:
                cells[col] = v.text
        label = cells.pop("A", "").strip()
        if label:
            rows.append((label, cells))
    return rows


def _number(value) -> int:
    """'001', 1 and '1.0' are the same neighbourhood number."""
    f = float(value)
    if f != int(f):
        raise ValueError(f"not a neighbourhood number: {value}")
    return int(f)


def profile(path) -> pd.DataFrame:
    """number and income per neighbourhood, from the rows named by NUMBER and INCOME."""
    found = sheet_rows(path, SHEET)
    rows = {}
    for label in (NAME, NUMBER, INCOME):
        hits = [cells for lab, cells in found if lab == label]
        if len(hits) != 1:  # a wanted label must name exactly one row
            raise ValueError(f"{len(hits)} rows labelled {label}")
        rows[label] = hits[0]
    cols = sorted(rows[NUMBER])
    return pd.DataFrame(
        {
            "number": [_number(rows[NUMBER][c]) for c in cols],
            "income": [float(rows[INCOME][c]) for c in cols],  # KeyError or ValueError if bad
        }
    )


def income_table(prof: pd.DataFrame, boundaries: pd.DataFrame, n: int = N) -> pd.DataFrame:
    """Join the profile to the boundary table on the number; names are the boundary names."""
    b = pd.DataFrame(
        {
            "number": boundaries.AREA_LONG_CODE.map(_number),
            "name": boundaries.AREA_NAME.astype(str).str.strip(),
        }
    )
    if len(prof) != n or len(b) != n or set(prof.number) != set(b.number):
        raise ValueError(f"expected the same {n} neighbourhood numbers in both files")
    if prof.number.duplicated().any() or not (prof.income > 0).all():
        raise ValueError("a neighbourhood number repeats or an income is missing")
    t = b.merge(prof, on="number").sort_values("number")
    return pd.DataFrame(
        {
            "number": t.number,
            "name": t.name,
            "median_household_income_2020": t.income.astype(int),
            "source": SOURCE,
        }
    )


def sha(path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()[:16]


def main() -> None:
    for p in (PROFILE, BOUNDARIES):
        if not p.exists():
            sys.exit(f"missing {p}\nfetch it once from {URLS[p]}")
    b = pd.read_csv(BOUNDARIES, usecols=["AREA_LONG_CODE", "AREA_NAME"])
    t = income_table(profile(PROFILE), b)
    t.to_csv(OUT, index=False)
    print(f"{len(t)} neighbourhoods -> {OUT.relative_to(ROOT)}")
    print(
        f"income {t.median_household_income_2020.min()} to {t.median_household_income_2020.max()}"
    )
    for p in (PROFILE, BOUNDARIES):
        print(f"sha256 {sha(p)}  {p.name}")


if __name__ == "__main__":
    main()
