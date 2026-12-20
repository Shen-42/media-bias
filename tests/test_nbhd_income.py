"""Neighbourhood income table: workbook reader and join (no network, no data/ file)."""

import zipfile

import pandas as pd
import pytest

from analysis import nbhd_income as ni

NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
RNS = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
SHARED = ["Neighbourhood Name", "Neighbourhood Number", "West Humber", "Mount Olive", "Rexdale"]


def _s(ref, i):  # a shared-string cell
    return f'<c r="{ref}" t="s"><v>{i}</v></c>'


def _n(ref, v):  # a numeric cell
    return f'<c r="{ref}"><v>{v}</v></c>'


def _inline(ref, text):
    return f'<c r="{ref}" t="inlineStr"><is><t xml:space="preserve">{text}</t></is></c>'


INCOME_ROW = (
    _inline("A4", "  Median total income of household in 2020 ($)")
    + _n("B4", 94000)
    + _n("C4", 73500)
    + _n("D4", 81000)
)
ROWS = [
    _s("A1", 0) + _s("B1", 2) + _s("C1", 3) + _s("D1", 4),
    _s("A2", 1) + _n("B2", 1) + _n("C2", 2) + _n("D2", 3),
    # row 3 leaves out the empty cell C3: D3 must not slide into column C
    _inline("A3", "Total - Age groups") + _n("B3", 100) + _n("D3", 300),
    INCOME_ROW,
]


def _workbook(tmp_path, rows=ROWS):
    def sheet(rs):
        body = "".join(f"<row>{r}</row>" for r in rs)
        return f"<worksheet {NS}><sheetData>{body}</sheetData></worksheet>"

    path = tmp_path / "p.xlsx"
    with zipfile.ZipFile(path, "w") as z:
        z.writestr(
            "xl/workbook.xml",
            f'<workbook {NS} {RNS}><sheets><sheet name="notes" sheetId="1" r:id="rId1"/>'
            f'<sheet name="{ni.SHEET}" sheetId="2" r:id="rId2"/></sheets></workbook>',
        )
        z.writestr(
            "xl/_rels/workbook.xml.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Target="worksheets/sheet1.xml"/>'
            '<Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
        )
        z.writestr(
            "xl/sharedStrings.xml",
            f"<sst {NS}>" + "".join(f"<si><t>{t}</t></si>" for t in SHARED) + "</sst>",
        )
        z.writestr("xl/worksheets/sheet1.xml", sheet([_inline("A1", ni.NUMBER) + _n("B1", 999)]))
        z.writestr("xl/worksheets/sheet2.xml", sheet(rows))
    return path


def test_rows_are_read_by_label_and_cell_reference(tmp_path):
    rows = dict(ni.sheet_rows(_workbook(tmp_path), ni.SHEET))
    assert rows[ni.NAME] == {"B": "West Humber", "C": "Mount Olive", "D": "Rexdale"}
    assert rows["Total - Age groups"] == {"B": "100", "D": "300"}  # the gap stays a gap
    assert rows[ni.INCOME]["C"] == "73500"  # the label's leading spaces are stripped


def test_profile_takes_number_and_income_from_the_named_sheet(tmp_path):
    p = ni.profile(_workbook(tmp_path))
    assert p.to_dict("list") == {"number": [1, 2, 3], "income": [94000.0, 73500.0, 81000.0]}


def test_a_missing_label_raises(tmp_path):
    with pytest.raises(ValueError, match="0 rows labelled"):
        ni.profile(_workbook(tmp_path, ROWS[:3]))


def test_a_wanted_label_that_repeats_raises(tmp_path):
    with pytest.raises(ValueError, match="2 rows labelled"):
        ni.profile(_workbook(tmp_path, [*ROWS, INCOME_ROW.replace("4", "5")]))


def test_other_labels_may_repeat(tmp_path):
    again = _inline("A5", "Total - Age groups") + _n("B5", 7)
    assert len(ni.profile(_workbook(tmp_path, [*ROWS, again]))) == 3


def test_a_missing_sheet_raises(tmp_path):
    with pytest.raises(ValueError, match="no sheet"):
        ni.sheet_rows(_workbook(tmp_path), "absent")


def test_a_non_numeric_income_raises(tmp_path):
    bad = ROWS[:3] + [INCOME_ROW.replace("<v>73500</v>", "<v>x</v>")]
    with pytest.raises(ValueError):
        ni.profile(_workbook(tmp_path, bad))


def _boundaries(codes=("001", 2, "3.0")):
    # the boundary names are the KSI spelling; the profile spells the second one differently
    names = ["West Humber", "Mount Olive-Silverstone", "Rexdale"]
    return pd.DataFrame({"AREA_LONG_CODE": codes, "AREA_NAME": names})


def test_join_is_on_the_number_and_keeps_the_boundary_name(tmp_path):
    t = ni.income_table(ni.profile(_workbook(tmp_path)), _boundaries(), n=3)
    assert list(t.columns) == ["number", "name", "median_household_income_2020", "source"]
    assert t.name.tolist() == ["West Humber", "Mount Olive-Silverstone", "Rexdale"]
    assert t.median_household_income_2020.tolist() == [94000, 73500, 81000]


def test_an_unmatched_number_raises(tmp_path):
    with pytest.raises(ValueError, match="same 3"):
        ni.income_table(ni.profile(_workbook(tmp_path)), _boundaries((1, 2, 4)), n=3)


def test_a_wrong_count_raises(tmp_path):
    with pytest.raises(ValueError):
        ni.income_table(ni.profile(_workbook(tmp_path)), _boundaries(), n=158)
