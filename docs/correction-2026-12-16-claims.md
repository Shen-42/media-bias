# Published claims changed by the second correction

The list used to update the documents on 16 December 2026 (see `docs/correction-2026-12-16.md`). A reader agent compared every sentence with a number or a comparison in the write-up, README, SUMMARY, site and first correction note against the published and the dry-run tables. About 215 printed numbers change. Format: published -> dry run.

## Comparison that changes status

- CityNews vs CTV, vehicle named in the impact clause, body text: 63% (58–68) vs 53% (49–58), overlap -> 63% (58–67) vs 52% (47–56), separate. The wording "no longer separates" is wrong at `docs/writeup.md:7` and `:68`, `SUMMARY.md:32`, `site/index.html:54` (hard-coded in `site/build.py:490`) and `docs/correction-2026-12-15.md:36`.
- "5 of 72 outlet comparisons do not overlap" -> 6 of 72, at `docs/writeup.md:68`, `SUMMARY.md:32`, `site/index.html:54`, `docs/correction-2026-12-15.md:42`.

No other comparison stated in these documents changes status or direction. The other interval flips in `docs/correction-2026-12-16.md` are in tables the documents do not describe as differences.

## Headline figures

- Main count: 93.9% (92.7–95.1) -> 92.3% (91.0–93.5) (`docs/writeup.md:7`, `docs/correction-2026-12-15.md:11`).
- Counting any person as a driver: 90.9% (89.6–92.4) of 1,794 -> 90.4% (88.9–91.8) of 1,838.
- Toronto crash articles 979 -> 997; linked to a police release 218 -> 222; newsroom crash sentences 1,684 -> 1,726.
- Police-matched: 91.1% (85.5–96.0) of 112 -> 87.7% (81.2–93.3) of 114.
- `docs/writeup.md:7`: "about four points" from the error fix -> 3.3; "other three points" -> 1.9.
- Driver mentioned in the article: 80% (78–83) -> 81% (78–83).
- "Accident": 0.7% -> 0.6%. No agent: 38% -> 37%. Police-matched active 30% -> 31%.
- Toronto vs Vancouver, no driver named: 88% (86–90) vs 75% (70–81) -> 87% (85–89) vs 74% (68–79).

## Number-only changes by document

| Document | Claims checked | Changed |
|---|---|---|
| `docs/writeup.md` | 220 | 106 |
| `README.md` | 7 | 3 |
| `SUMMARY.md` | 42 | 13 |
| `site/index.html` | 107 | 57 |
| `docs/correction-2026-12-15.md` | 60 | 38 |

Most move by a point or less. The site is regenerated from the tables except the hard-coded sentence above.

## Not compared

The police-records table, the bike-lane and transit tables, and the UD, French, extension-parser and rewrite checks have no dry-run version. Several counts in the first correction note (65, 13, 10, 20, "43 of 112") and "3,123 crash sentences" trace to no table.

## Already inconsistent with the published tables (found in passing, not fixed)

- `docs/writeup.md:48` police passive prints 30%; the table has 29%.
- `docs/writeup.md:52` intransitive interval prints 3–5; the table has 3–4.
- `SUMMARY.md:24` focus interval prints 60–66; the table has 60–65.
- `SUMMARY.md:77` Vancouver prints 76% (71–81); the table has 75% (70–81).
- `docs/writeup.md:67` "quotes add under one point to each"; ordinary drivers gain 1.3.
- `docs/writeup.md:90–91` disagreement macro-F1 prints 0.94 and 0.50; the table has 0.98 and 0.52.

## After the update

All of the above was applied on 16 December 2026, and the six inconsistencies were fixed. Counts that no table gives were recounted from the database: 3,197 crash sentences in scope (was 3,123); "accident" in 36 of them and in 72 of 997 articles (was 70 of 979). "83% (81–86)" in `SUMMARY.md` (vehicle, when a driver or vehicle is mentioned) had no table behind its interval; it is now 83% (80–85), from the new `vehicle_when_named.csv` (D-136). The bike-lane and transit, UD, French and extension-parser figures were not recomputed.
