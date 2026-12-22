# W2 before/after workflow comparison (source seam; NOT LIVE)

EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL on INERT fixtures. Not LIVE. No recorded incident command was executed.

## Selected sub-intent family (J04 / J06 / J07, structured-data part only)
Information need: "given JSON already read from an authorized workspace file, report its exact keys/count, a bounded excerpt, or one exact record".

| Dimension | BEFORE (baseline) | AFTER (qualified alternative) |
|---|---|---|
| Route | `run_commands` with `python3 -c` / heredoc json script | incumbent `read_files` (authorized read) + new `inspect_json` (read-class) |
| Resource authority | workspace read (incumbent) | SAME workspace read (incumbent) |
| Protection conditions | unchanged | unchanged |
| Incumbent shell decision for the interpreter request | ASK (RECOMPUTED-CLASS: arbitrary interpreter execution; frozen AA-05-01/06 family) — NOT changed by this ACT | n/a (no shell request) |
| Manual approval publications | 1 per interpreter command | 0 (both steps are read-class under the incumbent readFiles authority) |
| Distinct committed waits | 1 | 0 |
| Result quality | exact keys/count/record (interpreter) | EQUIVALENT: exact keys/count/sorted keys/exact record/bounded excerpt — independently calculated expectations, 18/18 tests, 14/14 correspondence rows, 0 mismatches |
| Strict reduction | — | 1 -> 0 manual approval publications for the same need, same authority, same protection, equivalent completed output |

NOTE: the replacement removes the NEED for the interpreter, it does not approve it. The original shell decision is untouched; a caller that still asks for `python3` still gets ASK.

## Remaining whole-workflow portions (NOT delivered; explicit gaps)
- J01: opaque compound shell request + metadata composition — remains a correct ASK; authorized read/list parts are incumbent capabilities only.
- J02/J03: exact checksum/integrity metadata — no qualified native-read protection authority exists (AA-05-02-C2 fail-closed preserved). A digest of projected/bounded text is NEVER offered as file verification.
- J05: sibling repository access — separate operator authorization and a qualified resource boundary are absent; AA-05-09 review consent confers no access; no reduction claimed.
- J04/J06/J07 also contain discovery/line-count portions that `inspect_json` does not provide (it opens no path); those remain with incumbent authorized operations.
