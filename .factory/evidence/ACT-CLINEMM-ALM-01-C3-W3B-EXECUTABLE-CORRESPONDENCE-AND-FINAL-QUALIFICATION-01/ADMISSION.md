# W0 — admission record

ACT: `ACT-CLINEMM-ALM-01-C3-W3B-EXECUTABLE-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01`
Short ID: `ALM-01-C3`
Date: 2026-12-29
Mode: qualification-only continuation of ALM-01-C2.

## Admitted environment

| Fact | Value |
| --- | --- |
| Branch | `main` |
| Admission HEAD | `d9db638f865ab6606ade6ed485c3e21054adc713` |
| Admission tree | `72e28ee48b35b64e249c4fe8391590d61ffc45b7` |
| Tracked dirt at admission | none |
| Untracked at admission | none |
| Protected stashes / extra worktrees | none created or touched |
| Inherited C2 qualifying source | `635ce25d09ac67b8bc00914e134e36b6f6b585fb` / tree `512520c10921f60d1e9826019eca6d27863a8e80` |

## Frozen anchors verified byte-identical (worktree AND committed blob)

| Anchor | SHA-256 | Matches declared |
| --- | --- | --- |
| `tools/formal-verification/verification/alm01c2.correspondence.manifest.json` | `46f16e2ea3b291c86ade03f03c0876269e563c2687a756ae7c3c7151273291ae` | yes |
| `tools/formal-verification/verification/alm01c2.receiving-consent.dfy` | `efc1cbb431931cd7bddb7b7056d26dcf3e50837b740cecb8d371df52bbdfa550` | yes |
| `tools/formal-verification/verification/alm01c2.correspondence-harness.dfy` | `a908308692a3acf945be2f7da683aaece24f8eec169aba4374784db595c2ab8b` | yes |
| `tools/formal-verification/verification/alm01c1.learn-admission.dfy` | `1bd1b7a2fae7d8105216cd83543dca931c9d4bb4a2d31317447929053668b8a7` | yes |
| C2 `w3/oracle-rows.txt` (21 sealed oracle rows) | `0008d781a7dc04c0c0a0ba3fdf1df5bca4965cadb5ad229bb0b9a89dd1c3236d` | yes |

Per-anchor digests (worktree, committed blob, frozen expectation) are recorded
machine-readably in `w2/correspondence-run.json` → `frozenAnchors`.

The frozen C2 corpus (108 rows / 103-row prefix) was NOT copied, reconstructed
or appended; the corpus is unchanged (`CORPUS_DELTA=NONE`).

## Delta classes declared by this ACT

`PRODUCTION_DELTA=NONE` · `FORMAL_MODEL_DELTA=NONE` · `FORMAL_HARNESS_DELTA=NONE` · `CORPUS_DELTA=NONE`

Every C3 file is ACT-owned and additive:

| Path | Role |
| --- | --- |
| `apps/vscode/src/sdk/__tests__/alm01c2.w3.correspondence.test.ts` | real-seam 21-row witness (frozen manifest origin) |
| `tools/formal-verification/verification/alm01c3.correspondence.interpretation.json` | C3 interpretation / schema sidecar, bound to the frozen manifest digest, predeclared before capture |
| `tools/formal-verification/verification/alm01c2.correspondence.ts` | strict comparator + controls + V3 necessity |
| `tools/formal-verification/verification/alm01c3.correspondence-run.ts` | separate-children runner + receipts |

## Work-ledger decomposition (non-cyclic)

`c3-correspondence` (W1–W2) · `c3-seal` (W3) · `extension-typecheck` · `repository-hygiene` · `root`.
No item was marked blocked; the single quantum expiry was renewed by re-selection.
