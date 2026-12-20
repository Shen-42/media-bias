"""The TDM Studio bundle, on synthetic documents (tdm/fixtures) and hand-built databases."""

import ast
import json
import sqlite3
import subprocess
import sys
import zipfile
from pathlib import Path

import pytest

from collect.dedupe import shingles
from common import config, db
from tdm import build, export, ingest, preflight, run
from tests.test_extension_py_files import NO_EDITABLE

FIXTURES = Path(ingest.__file__).parent / "fixtures"


def _doc(tmp_path, body="<FullText>&lt;p&gt;A body line.&lt;/p&gt;</FullText>", **fields):
    f = {"goid": "<GOID>123</GOID>", "date": "<NumericDate>2025-03-04</NumericDate>"}
    f |= {"pub": "<PubFrosting><Title>Toronto Star</Title></PubFrosting>"}
    f |= {"title": "<TitleAtt><Title>A headline</Title></TitleAtt>"} | fields
    path = tmp_path / "doc.xml"
    path.write_text(f"<R>{f['goid']}{f['title']}{f['date']}{f['pub']}{body}</R>")
    return path


# --- reader ---


def test_read_nested_fixture():
    doc, why = ingest.read(FIXTURES / "1000000001.xml")
    assert why is None
    assert (doc["goid"], doc["published"], doc["publication"]) == (
        "1000000001",
        "2025-03-04",
        "Toronto Star",
    )
    assert doc["title"] == "Pedestrian struck by driver in Scarborough"
    lines = doc["text"].split("\n")
    assert len(lines) == 7 and lines[0].startswith("A 34-year-old pedestrian was struck")
    assert "<" not in doc["text"]


def test_read_flat_fixture_takes_the_headline_and_publication_by_parent():
    doc, why = ingest.read(FIXTURES / "1000000002.xml")
    assert why is None and doc["publication"] == "The Toronto Sun"
    assert doc["title"].startswith("Pedestrian seriously hurt")


def test_body_order_is_fulltext_then_hiddentext_then_text(tmp_path):
    three = "<FullText>full</FullText><HiddenText>hidden</HiddenText><Text>text</Text>"
    assert ingest.read(_doc(tmp_path, three))[0]["text"] == "full"
    two = "<FullText> </FullText><HiddenText>hidden</HiddenText><Text>text</Text>"
    assert ingest.read(_doc(tmp_path, two))[0]["text"] == "hidden"
    one = "<FullText/><HiddenText></HiddenText><X><Text>text</Text></X>"
    assert ingest.read(_doc(tmp_path, one))[0]["text"] == "text"


@pytest.mark.parametrize(
    ("fields", "reason"),
    [
        ({"goid": ""}, "no_goid"),
        ({"goid": "<GOID>abc-12</GOID>"}, "no_goid"),
        ({"date": ""}, "no_date"),
        ({"date": "<NumericDate>2025-13-40</NumericDate>"}, "no_date"),
        ({"body": "<FullText>&lt;p&gt; &lt;/p&gt;</FullText>"}, "no_text"),
        ({"pub": "<PubFrosting><Title>Ottawa Citizen</Title></PubFrosting>"}, None),
    ],
)
def test_skip_reasons(tmp_path, fields, reason):
    doc, why = ingest.read(_doc(tmp_path, **fields))
    assert doc is None
    assert why == (reason or "other_publication:ottawa citizen")


def test_not_xml_and_a_good_document_as_the_negative_case(tmp_path):
    assert ingest.read(FIXTURES / "broken.xml") == (None, "not_xml")
    assert ingest.read(_doc(tmp_path))[1] is None


def test_compact_date_is_accepted_and_a_missing_headline_is_kept(tmp_path):
    doc, why = ingest.read(_doc(tmp_path, date="<NumericDate>20250304</NumericDate>", title=""))
    assert why is None and doc["published"] == "2025-03-04" and doc["title"] is None


def test_html_to_text():
    raw = "&lt;p&gt;Tom &amp;amp; Ann   walked.&lt;/p&gt;"
    raw += "&lt;p&gt;Second&lt;br/&gt;line &lt;b&gt;bold&lt;/b&gt;&lt;/p&gt;"
    assert ingest.html_to_text(raw) == "Tom & Ann walked.\nSecond\nline bold"
    assert ingest.html_to_text("plain text") == "plain text"


@pytest.mark.parametrize(
    ("title", "outlet"),
    [
        ("Toronto Star", "star"),
        ("The Toronto Star", "star"),
        ("toronto sun", "sun"),
        ("The Globe and Mail", "globe"),
        ("Globe & Mail", "globe"),
        ("Ottawa Citizen", None),
        ("Toronto Star (Online)", None),
        ("", None),
    ],
)
def test_outlet_for(title, outlet):
    assert ingest.outlet_for(title) == outlet


def test_ingest_counts_and_second_run_adds_nothing(tmp_path):
    con = db.connect(str(tmp_path / "work.sqlite"))
    counts = ingest.ingest(FIXTURES, con)
    assert {k: v for k, v in counts.items() if k.startswith("stored")} == {
        "stored:star": 1,
        "stored:sun": 1,
        "stored:globe": 1,
    }
    assert (counts["not_xml"], counts["no_goid"], counts["other_publication"]) == (1, 1, 1)
    assert counts["other_publication:ottawa citizen"] == 1
    row = con.execute("SELECT * FROM articles WHERE id = '1000000002'").fetchone()
    assert (row["outlet"], row["url"], row["published"]) == (
        "sun",
        "proquest:1000000002",
        "2025-03-05",
    )
    again = ingest.ingest(FIXTURES, con)
    assert again["duplicate"] == 3 and not any(k.startswith("stored") for k in again)
    assert con.execute("SELECT COUNT(*) FROM articles").fetchone()[0] == 3


def test_the_sun_fixture_is_a_near_copy_of_the_star_fixture():
    a, b = (shingles(ingest.read(FIXTURES / f"100000000{n}.xml")[0]["text"]) for n in (1, 2))
    assert len(a) >= 20 and len(a & b) / len(a | b) > 0.85


# --- run ---


def test_run_passes_the_work_path_to_every_step(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(run.subprocess, "run", lambda cmd, **kw: calls.append((cmd, kw)))
    monkeypatch.chdir(tmp_path)
    assert run.main([str(FIXTURES), "--work", "work.sqlite"]) == 0
    work = str((tmp_path / "work.sqlite").resolve())
    assert [c[0][1:] for c in calls] == [["-m", step, "--db", work] for step in run.STEPS]
    assert all(kw["check"] and kw["cwd"] == config.ROOT for _, kw in calls)
    con = sqlite3.connect(work)
    assert con.execute("SELECT COUNT(*) FROM articles").fetchone()[0] == 3
    # every sentence-free database still gets a text source pass without error
    assert con.execute("SELECT COUNT(*) FROM sentences").fetchone()[0] == 0


def test_run_needs_work_and_refuses_the_main_corpus(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(run.subprocess, "run", lambda *a, **k: pytest.fail("a step ran"))
    with pytest.raises(SystemExit):
        run.main([str(FIXTURES)])
    main_db = tmp_path / "corpus.sqlite"
    monkeypatch.setattr(run.config, "path", lambda rel: main_db)
    assert run.main([str(FIXTURES), "--work", str(main_db)]) == 2
    assert not main_db.exists()
    assert run.main([str(tmp_path / "missing"), "--work", str(tmp_path / "w.sqlite")]) == 2


def test_same_outlet_groups(tmp_path):
    con = db.connect(str(tmp_path / "w.sqlite"))
    rows = [("1", "star", "1"), ("2", "star", "1"), ("3", "sun", "3"), ("4", "globe", "3")]
    for i, outlet, group in rows:
        con.execute(
            "INSERT INTO articles (id, outlet, url, wire_group) VALUES (?,?,?,?)",
            (i, outlet, f"proquest:{i}", group),
        )
    assert run.same_outlet_groups(con) == 1  # group 1 sits inside the Star; group 3 does not


# --- export ---

IMPACT = "A cyclist was hit by the driver of a grey Honda near the lake on Friday morning."
OTHER = "It struck a second person a few metres away, witnesses told the paper that day."


def _work(tmp_path, labels=None):
    """Two crash articles (one outside Toronto) and one that is no crash article."""
    path = tmp_path / "work.sqlite"
    con = db.connect(str(path))
    arts = [
        ("11", "star", "2025-01-05", 1, 1, "Cyclist hit by driver near the lake in Toronto"),
        ("12", "globe", "2025-02-05", 1, 0, "Cyclist hit by driver on a highway in Alberta"),
        ("13", "sun", "2024-02-05", 0, 0, "Council passes the budget after a long debate"),
    ]
    for aid, outlet, day, crash, toronto, title in arts:
        con.execute(
            "INSERT INTO articles (id, outlet, url, title, published, text, is_crash, is_toronto,"
            " severity, road_users, hit_and_run, article_type, crash_id) VALUES"
            " (?,?,?,?,?,?,?,?,'injury','[\"cyclist\", \"driver\"]',0,'initial',?)",
            (aid, outlet, f"proquest:{aid}", title, day, f"{IMPACT}\n{OTHER}", crash, toronto)
            + ("c00001" if crash else None,),
        )
        sents = [("h", "headline", 0, title, 1), ("b", "body", 0, IMPACT, 1)]
        sents += [("b", "body", 1, OTHER, 1), ("b", "body", 2, "Police are investigating.", 0)]
        for code, part, idx, text, is_crash in sents:
            sid = f"{aid}:{code}:{idx}"
            con.execute(
                "INSERT INTO sentences (id, article_id, part, idx, text, is_crash, quoted,"
                " attributed, text_source) VALUES (?,?,?,?,?,?,0,0,'newsroom')",
                (sid, aid, part, idx, text, is_crash and crash),
            )
            if not (is_crash and crash):
                continue
            make = (idx == 1, "'the Honda' is shown hitting")
            values = {
                "voice": "active" if idx == 1 else "passive_with_agent",
                "driver_reference": "vehicle" if idx == 1 else "person",
                "focus": "vru",
                "vru_as_actor": "false",
                "accident_term": "false",
                "occupant_cue": "false",
                "hitter": "other" if make[0] else "driver",
            } | (labels or {})
            for label, value in values.items():
                evidence = make[1] if label == "hitter" and make[0] else "evidence text here"
                con.execute(
                    "INSERT INTO labels (sentence_id, label, source, value, evidence)"
                    " VALUES (?,?,'rule',?,?)",
                    (sid, label, value, evidence),
                )
    con.commit()
    con.close()
    return path


def _export(tmp_path, *extra):
    out = tmp_path / "export.sqlite"
    code = export.main(["--work", str(tmp_path / "work.sqlite"), "--out", str(out), *extra])
    return code, out


def _all(out, table):
    return sqlite3.connect(out).execute(f"SELECT * FROM {table}").fetchall()


def test_export_tables_columns_and_row_filters(tmp_path):
    _work(tmp_path)
    code, out = _export(tmp_path)
    assert code == 0
    con = sqlite3.connect(out)
    names = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")]
    assert sorted(names) == sorted(export.TABLES)
    for table, columns in export.ALLOWED.items():
        got = [r[1] for r in con.execute(f"PRAGMA table_info({table})")]
        assert got == list(columns)
    assert [r[0] for r in _all(out, "articles")] == ["11", "12"]  # crash articles only
    # crash sentences of the in-scope article only; the key needs part (two rows at idx 0)
    assert [r[:3] for r in _all(out, "sentences")] == [
        ("11", "body", 0),
        ("11", "body", 1),
        ("11", "headline", 0),
    ]
    assert {r[0] for r in _all(out, "labels")} == {"11"}
    assert ("globe", "2025", 1, 1, 0) in _all(out, "counts")
    assert ("sun", "2024", 1, 0, 0) in _all(out, "counts")
    assert dict(_all(out, "meta"))["bundle_commit"] == "unknown"


def test_export_adds_hitter_other_and_the_rates(tmp_path):
    _work(tmp_path)
    _, out = _export(tmp_path)
    labels = {(r[1], r[2], r[3]): r[4] for r in _all(out, "labels")}
    assert labels[("body", 1, "hitter_other")] == "make"
    assert ("body", 0, "hitter_other") not in labels
    rates = {r[2]: r for r in _all(out, "rates") if r[0] == "star"}
    # two non-quoted body crash sentences in one initial report with a crash headline
    assert rates["driver_not_agent"][3:] == (0.5, 0.5, 0.5, 2, 1)
    assert rates["vehicle_broad"][3] == 0.5 and rates["vehicle_word"][3] == 0.0
    assert rates["voice_passive_with_agent"][3] == 0.5 and rates["driver"][3] == 0.5
    assert {r[0] for r in _all(out, "rates")} == {"star"}


def test_export_holds_no_five_word_run_of_any_text(tmp_path):
    work = _work(tmp_path)
    _, out = _export(tmp_path)
    con = sqlite3.connect(work)
    texts = [r[0] for r in con.execute("SELECT text FROM sentences")]
    texts += [r[0] for r in con.execute("SELECT evidence FROM labels")]
    runs = set().union(*(shingles(t) for t in texts))
    assert len(runs) > 20
    for table in export.TABLES:
        for row in _all(out, table):
            assert not runs & shingles(" ".join(map(str, row))), table


def test_export_of_an_empty_dataset(tmp_path):
    db.connect(str(tmp_path / "work.sqlite")).close()
    code, out = _export(tmp_path)
    assert code == 0
    assert all(_all(out, t) == [] for t in export.TABLES if t != "meta")


def test_a_sentence_in_a_label_value_stops_the_export(tmp_path, capsys):
    _work(tmp_path, labels={"voice": IMPACT})
    code, out = _export(tmp_path)
    assert code == 2 and not out.exists()
    printed = capsys.readouterr().out
    assert "labels.value" in printed and "cyclist" not in printed


@pytest.mark.parametrize(
    ("table", "row"),
    [
        ("articles", ("11", "post", "2025-01-05", 1, "injury", "[]", 0, "initial", None, None, 1)),
        ("articles", ("11", "star", "Jan 5", 1, "injury", "[]", 0, "initial", None, None, 1)),
        ("articles", ("11", "star", "2025-01-05", 2, "injury", "[]", 0, "initial", None, None, 1)),
        ("articles", ("11", "star", "2025-01-05", 1, "injury", '["a man"]', 0, "initial", None)
         + (None, 1)),
        ("articles", ("11", "star", "2025-01-05", 1, "injury", "not json", 0, "initial", None)
         + (None, 1)),
        ("articles", ("11", "star", "2025-01-05", 1, None, "[]", 0, "initial", None, None, 1)),
        ("articles", ("file-11", "star", "2025-01-05", 1, "injury", "[]", 0, "initial", None)
         + (None, 1)),
        ("sentences", ("11", "lede", 0, 0, 0)),
        ("sentences", ("11", "body", -1, 0, 0)),
        ("sentences", ("11", "body", 0, True, 0)),
        ("labels", ("11", "body", 0, "new_label", "true")),
        ("labels", ("11", "body", 0, "voice", "true")),
        ("rates", ("star", "2025", "accident_term", 1.5, 0.0, 1.0, 3, 2)),
        ("rates", ("star", "2025", "some measure", 0.5, 0.0, 1.0, 3, 2)),
        ("counts", ("star", "25", 1, 1, 1)),
        ("meta", ("python", "3.11.8 (main, a long build string)")),
        ("meta", ("note", "3.11.8")),
        ("sentences", ("11", "body", 0, 0)),
    ],
)  # fmt: skip
def test_check_rejects_one_bad_value_per_kind(table, row):
    with pytest.raises(export.ExportError):
        export.check(table, row)


def test_check_accepts_good_rows_and_nulls_only_where_allowed():
    export.check("articles", ("11", "star", "2025-01-05", 1, "injury", '["cyclist"]', 0)
                 + ("initial", "c00012", "10", 0))  # fmt: skip
    export.check("articles", ("11", "star", "2025-01-05", 1, "injury", "[]", 0, "initial", None)
                 + (None, 1))  # fmt: skip
    export.check("rates", ("sun", "2024", "driver_not_agent", None, None, None, 0, 0))
    export.check("labels", ("11", "headline", 3, "hitter_other", "it"))


def test_existing_output_size_limit_and_table_choice(tmp_path, capsys):
    _work(tmp_path)
    code, out = _export(tmp_path, "--tables", "rates", "counts", "meta")
    assert code == 0
    tables = "SELECT name FROM sqlite_master WHERE type = 'table'"
    names = {r[0] for r in sqlite3.connect(out).execute(tables)}
    assert names == {"rates", "counts", "meta"}
    before = out.read_bytes()
    assert _export(tmp_path)[0] == 2 and out.read_bytes() == before  # left alone
    out.unlink()
    assert _export(tmp_path, "--max-mb", "0")[0] == 3
    assert "do not request" in capsys.readouterr().out


# --- preflight ---


def test_preflight_pins_equal_the_config():
    spacy = config.load()["models"]["spacy"]
    assert preflight.MODELS == {
        spacy["parser"]: spacy["parser_version"],
        spacy["fast"]: spacy["fast_version"],
    }


def test_preflight_reports_a_missing_package_and_a_wrong_version(monkeypatch, capsys):
    versions = {n: "1.0" for n in preflight.PACKAGES} | preflight.MODELS | {"spacy": "3.8.2"}

    def version(name):
        if name not in versions:
            raise preflight.metadata.PackageNotFoundError(name)
        return versions[name]

    monkeypatch.setattr(preflight.metadata, "version", version)
    monkeypatch.setattr(preflight, "smoke", lambda: pytest.fail("the fixtures were run"))
    assert all(ok for _, _, ok in preflight.requirements())
    assert preflight.main(["--no-smoke"]) == 0
    del versions["torch"]
    versions["spacy"] = "3.7.5"
    versions["en_core_web_trf"] = "3.8.1"
    failed = {name for name, _, ok in preflight.requirements() if not ok}
    assert failed == {"torch", "spacy", "en_core_web_trf"}
    assert preflight.main([]) == 1
    assert "NO  torch missing" in capsys.readouterr().out


def test_preflight_fails_on_an_old_python_and_on_a_different_label(monkeypatch, tmp_path):
    monkeypatch.setattr(preflight, "PYTHON", (99, 0))
    assert ("python", False) in {(n, ok) for n, _, ok in preflight.requirements()}
    con = db.connect(str(tmp_path / "w.sqlite"))
    con.execute(
        "INSERT INTO labels (sentence_id, label, source, value)"
        " VALUES ('1:b:0','voice','rule','active')"
    )
    con.commit()
    work = tmp_path / "w.sqlite"
    assert preflight.differences(work, {"1:b:0": {"voice": "active"}}) == []
    diffs = preflight.differences(work, {"1:b:0": {"voice": "nominal", "hitter": "driver"}})
    assert diffs == [
        "1:b:0 hitter: expected driver, got None",
        "1:b:0 voice: expected nominal, got active",
    ]


def test_preflight_source_keeps_to_python_39_and_the_standard_library():
    source = Path(preflight.__file__).read_text()
    tree = ast.parse(source, feature_version=(3, 9))
    top = [n for n in tree.body if isinstance(n, ast.Import | ast.ImportFrom)]
    modules = {a.name.split(".")[0] for n in top if isinstance(n, ast.Import) for a in n.names}
    modules |= {n.module.split(".")[0] for n in top if isinstance(n, ast.ImportFrom)}
    assert modules <= set(sys.stdlib_module_names)
    assert Path(preflight.__file__).with_name("__init__.py").read_text() == ""


def test_expected_labels_use_export_label_values():
    expected = json.loads((FIXTURES / "expected.json").read_text())
    for labels in expected.values():
        for label, value in labels.items():
            assert value in export.LABEL_VALUES[label]


# --- build ---


def test_bundle_imports_in_isolation_and_holds_no_data(tmp_path):
    out = build.build(tmp_path / "bundle.zip")
    with zipfile.ZipFile(out) as z:
        names = z.namelist()
        z.extractall(tmp_path)
    assert all(n.startswith("tdm_bundle/") for n in names)
    assert not [n for n in names if "/data/" in n or n.endswith((".sqlite", ".pyc"))]
    assert "tdm_bundle/BUNDLE_COMMIT" in names and "tdm_bundle/config/config.toml" in names
    assert not [n for n in names if n.startswith("tdm_bundle/analysis/tables")]
    assert not [n for n in names if n.startswith("tdm_bundle/eval/") and not n.endswith(".py")]
    root = str(tmp_path / "tdm_bundle")
    code = NO_EDITABLE + (
        "sys.path.insert(0, sys.argv[1]); import tdm.run, tdm.export, tdm.preflight, nlp.sentences;"
        "import collect.crash, collect.dedupe, common.config;"
        "assert tdm.export.__file__.startswith(sys.argv[1]);"
        "assert nlp.sentences.__file__.startswith(sys.argv[1]);"
        "assert str(common.config.ROOT) == sys.argv[1]"
    )
    r = subprocess.run([sys.executable, "-I", "-c", code, root], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr


def test_a_bundle_without_a_pipeline_module_fails_to_import(tmp_path):
    out = build.build(tmp_path / "bundle.zip")
    with zipfile.ZipFile(out) as z:
        z.extractall(tmp_path)
    (tmp_path / "tdm_bundle" / "nlp" / "overlap.py").unlink()
    code = NO_EDITABLE + "sys.path.insert(0, sys.argv[1]); import tdm.run"
    root = str(tmp_path / "tdm_bundle")
    r = subprocess.run([sys.executable, "-I", "-c", code, root], capture_output=True, text=True)
    assert r.returncode != 0


# --- with the spaCy models ---


@pytest.mark.models
def test_fixtures_label_export_and_preflight_with_models(tmp_path):
    work, out = tmp_path / "work.sqlite", tmp_path / "export.sqlite"
    assert run.main([str(FIXTURES), "--work", str(work)]) == 0
    con = sqlite3.connect(work)
    arts = {r[0]: r[1:] for r in con.execute(
        "SELECT id, is_crash, is_toronto, wire_group, is_canonical FROM articles"
    )}  # fmt: skip
    assert arts["1000000001"] == (1, 1, "1000000001", 1)  # the Star copy is canonical
    assert arts["1000000002"] == (1, 1, "1000000001", 0)  # the near copy joins its group
    assert arts["1000000003"][0] == 0  # the budget story is no crash article
    expected = json.loads((FIXTURES / "expected.json").read_text())
    assert preflight.differences(work, expected) == []
    assert export.main(["--work", str(work), "--out", str(out)]) == 0
    runs = set().union(*(shingles(r[0]) for r in con.execute("SELECT text FROM sentences")))
    for table in export.TABLES:
        for row in _all(out, table):
            assert not runs & shingles(" ".join(map(str, row))), table
