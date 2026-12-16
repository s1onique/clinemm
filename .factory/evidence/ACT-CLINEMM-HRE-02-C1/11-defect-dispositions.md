# 11 - Defect dispositions (D01-D12)

Every RED status below was produced by `tools/verify-measurements.ts` (see
`10-red-witnesses.json`); every GREEN status by the same program's gates (see
`40-verification-results.json`). All eight mandated discriminators reproduced.

| Defect | RED status | Correction | GREEN status | Remaining limitation |
|---|---|---|---|---|
| D01 epoch population | RED_REPRODUCED (R01) | Epoch counts recomputed with the origin filter; `fork_exclusive_commits` 147/1533/522/279/317/229 = 3027, all-population 583/2105/680/279/317/229 = 4193, production 1221 | PASS (C12) | The epoch-growth headline is withdrawn: fork share moves from 25.2% to 100%, so epoch ratios are confounded by the shared/fork mix |
| D02 Factory population | RED_REPRODUCED (R02, R03) | Five independent definitions published (204 / 190 / 1692 / 1819 / 915) and the cross-tabulation rebuilt on the narrow FACTORY_PROCESS category | PASS (C10, C11) | A classifier-derived count is not an upper or lower bound: the direction of relevant misclassifications is not established |
| D03 production ranking | RED_REPRODUCED (R04) | Ranking computed from individual records: F13 153, F03 147, F05 146, F02 134, F09 119 | PASS (C06) | none |
| D04 witness cardinality | RED_REPRODUCED (R05) | Exclusive projection 11 outright + 7 with secondary + 9 contradicted + 21 ambiguous = 48 | PASS (C09) | A rule-based screen, not an independent semantic audit |
| D05 F13 attribution basis | VERIFIED | 97 EXPLICIT_ACT_FAMILY / 190 SUBJECT_VOCABULARY / 290 SOURCE_PATH / 28 DOMAIN_FALLBACK = 605; the 'domain fallback accounts for all 605' claim is withdrawn | PASS (C08) | Broad-rule inflation of F13 remains a known, unquantified risk |
| D06 invalid confidence | RED_REPRODUCED (R06) | The single transposed row (`bc17f09e...`) is corrected to basis=EXPLICIT_ACT_FAMILY, confidence=UNKNOWN | PASS (C07) | Original confidence is unrecoverable, so UNKNOWN is the honest value |
| D07 authority totals | RED_REPRODUCED (R07) | 5 / 4 / 2 / 2 / 1 = 14; ACTIVE_COMPETING_EFFECT_EXECUTORS_CONFIRMED=0, DORMANT_EFFECT_ALGEBRA_CANDIDATES=1 | PASS (C18) | A bounded 14-domain inventory cannot establish the complete absence of competing runtime authority |
| D08 maturity semantics | VERIFIED | Exclusive projection over 40 catalogued identities; E8 to IMPLEMENTATION_INCOMPLETE, E9 to DORMANT_CANDIDATE | PASS (C17) | Implemented-capability cardinality is UNKNOWN; P17 is relabelled catalogue/initiative maturity |
| D09 figure inconsistencies | RED_REPRODUCED (R08) | Affected figures regenerated from the corrected datasets; epoch day convention unified to half-open | PASS (C14) | PDF/PNG export withheld (no backend in this environment) |
| D10 missing generator | CONFIRMED | Original generator at `/tmp/hre02/gen-figures.py` was never committed; a deterministic replacement is committed under `tools/` | PASS (C15) | Not byte-identical to the missing implementation |
| D11 entry-state ambiguity | UNRESOLVED_NONBLOCKING | The predecessor's 1 porcelain line at its entry cannot be identified; C1 entered with a clean worktree | n/a | Historical uncertainty is disclosed, not invented |
| D12 documentary residue | CORRECTED | Trailing whitespace trimmed in generated CSV cells; SHA descriptions disambiguated; rate-growth no longer called acceleration | n/a | Batch cleanup only |
