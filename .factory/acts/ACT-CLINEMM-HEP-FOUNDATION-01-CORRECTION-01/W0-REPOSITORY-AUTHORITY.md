# ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — W0 repository authority

## 1. Repository identity at correction entry

| Element | Value |
|---|---|
| Branch | `main` |
| HEAD | `d8b2b992fd3a0034a9f6668e1652c265a0c64db4` |
| HEAD subject | `ACT-CLINEMM-HEP-FOUNDATION-01: reconcile the terminal observations in the terminal report` |
| Worktree state at entry | clean — `git status --porcelain` returned 0 lines (untracked included) |

The predecessor's terminal commits are the three immediately preceding commits:
`d8b2b992f` (observation reconciliation), `775cbae73` (terminal report, evidence
manifest, harness fixes), `61d35703f` (qualification evidence artefacts).

## 2. Predecessor manifest verification

Command:

```bash
shasum -a 256 -c .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01/SHA256SUMS
```

Result: **exit 0 — 11 of 11 artefacts OK**, 0 mismatches, 0 missing.

| Artefact | Verification |
|---|---|
| `BENCHMARK-RAW.json` | OK |
| `LANGUAGE-QUALIFICATION.json` | OK |
| `LANGUAGE-QUALIFICATION.md` | OK |
| `POLICY-IDENTITY.json` | OK |
| `POLICY-SEAM-MAP.md` | OK |
| `SHADOW-WITNESS.jsonl` | OK |
| `TERMINAL-REPORT.md` | OK |
| `THREAT-MODEL.md` | OK |
| `VERIFICATION-WITNESSES.json` | OK |
| `VERIFICATION-WITNESSES.md` | OK |
| `W0-REPOSITORY-AUTHORITY.md` | OK |

**Every predecessor artefact is preserved byte-for-byte.** No predecessor file
is modified, renamed or removed by this correction. The correction's own
artefacts live under a sibling directory
(`.factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01/`), so the
predecessor's frozen evidence tree remains byte-identical.

## 3. Predecessor findings preserved (not reopened)

The following predecessor conclusions are carried forward **as-is** and are not
re-derived by this correction:

| Preserved conclusion | Predecessor locus |
|---|---|
| CEL is the selected **policy language** | `TERMINAL-REPORT.md` §3 |
| Dhall rejected on S09 (filesystem) and S10 (network) | `TERMINAL-REPORT.md` §4; `LANGUAGE-QUALIFICATION.md` |
| CUE retained for declarative manifests / constraint contracts | `TERMINAL-REPORT.md` §4 |
| Production-seam reconnaissance (`context.compaction` → `createContextCompactionPrepareTurn`) | `POLICY-SEAM-MAP.md` |
| Finite-domain verification over 16 declared states, 11 witnesses, 0 non-pass | `VERIFICATION-WITNESSES.md`; `TERMINAL-REPORT.md` §7 |
| Offline shadow evaluation using real-seam observations (5 receipts, 0 conservation FAILs) | `SHADOW-WITNESS.jsonl`; `TERMINAL-REPORT.md` §8 |

The predecessor's **language** decision (CEL over Dhall and CUE) is therefore
**not reopened**. What this correction re-opens is narrower and is stated
precisely in W2: the **evaluator implementation** choice for CEL, and the
**execution boundary** around it.

## 4. Scope of the correction

- No production source file is modified.
- No VSIX is installed.
- No production compaction behaviour is modified.
- No permanent runtime dependency is introduced to the extension host.
- No policy is activated.
- The qualification harness under `tools/hep-qualification/` is ACT-local
  tooling; this correction edits it only to repair the witnesses named in W1
  and to add the W3 boundary probe.

## 5. Disposition

**W0 SATISFIED.** Repository identity discovered, predecessor manifest verified
intact, all predecessor artefacts preserved byte-for-byte, predecessor findings
preserved without re-derivation. Terminal disposition is not `HALT_REPOSITORY_AUTHORITY`.
