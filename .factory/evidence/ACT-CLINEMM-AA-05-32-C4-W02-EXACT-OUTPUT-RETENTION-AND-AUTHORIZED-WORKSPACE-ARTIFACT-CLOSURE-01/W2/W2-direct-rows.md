# W2 — families C (byte identity), D (materialization), E (authority), F (snapshot scope)

ACT: ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01
All rows were emitted BY EXECUTION and frozen BEFORE any production edit (this ACT edits no production file).

Witnesses (ACT-owned, additive):
- `sdk/packages/core/src/extensions/tools/executors/aa0532c4.w02.bytes-artifact-scope.witness.test.ts` — C, D, F. **13/13 passed**.
- `sdk/packages/core/src/runtime/command-policy/aa0532c4.w02-authority.witness.test.ts` — E. **6/6 passed**
  (after one correction of MY OWN predicate: the first E06 attempt matched the substring `evidence` in
  `pathAuthorityEvidence`, which is a path-authority field, not a job-reference field. That was a fixture
  defect, not a production RED; the corrected row is the one frozen here.)

Raw rows: `W2/rows-familyCDF.jsonl` (13 rows) and `W2/rows-familyE.jsonl` (6 rows).

## Family C — exact byte identity (retained TEXT view vs raw bytes)

| key | observation | classification |
| --- | --- | --- |
| C01_EMPTY | `totalChars=0`, `dropped=false`, text `""` | COMPLETE_EMPTY |
| C02_ASCII_WHITESPACE | 13 code units; leading spaces/tab/newlines preserved exactly | EXACT_TEXT |
| C03_VALID_UTF8_MULTIBYTE | `A€B`: 5 bytes → 3 UTF-16 code units, text exact | EXACT_TEXT |
| C04_INVALID_UTF8 | bytes `41 FF FE 42` → text contains U+FFFD (`totalChars=4`); the redirected artifact readback is byte-identical (sha256 equal) | TEXT_LOSSY_ARTIFACT_BYTE_EXACT |
| C05_LOSSY_COLLISION | `41 FF 42` and `41 FE 42` decode to the SAME text while their sha256 differ | LOSSY_TEXT_COLLISION |
| C06_BINARY_NUL | `A\0B` survives the text view, 3 code units | EXACT_TEXT |
| C07_CAP_BOUNDARY | cap 8: 8 code units ⇒ `dropped=false`; 9 ⇒ `dropped=true`, 8 kept | UNIT_IS_UTF16_CODE_UNITS |
| C08_SAME_LENGTH_CONTROL | two distinct 12-code-unit outputs: equal length, different sha256 | SAME_LENGTH_DIFFERENT_CONTENT |

Measured: the retained snapshot is a bounded **UTF-16 text** view (rolling head+tail window over a UTF-8
decoder), **not** a raw byte store. Character count, decoded text and digest cannot establish raw byte
identity, and the decoded route is lossy for invalid UTF-8 (C04, C05). There is **no raw-retention
contract** at this seam, so this ACT records an **unsupported raw path** instead of fabricating a RED.
The raw-byte path that IS supported is the filesystem artifact (family D).

## Family D — materialization route (fixture artifact)

| key | observation | classification |
| --- | --- | --- |
| D01_REDIRECT_ARTIFACT_EXACT | supervised `/bin/sh -c 'printf … > destination'` in a self-owned fixture workspace; 9 bytes emitted (`OUT\0\xFF€\n`), artifact 9 bytes, **sha256 equal**, independent `readFileSync` readback, 1 producer start | EXACT_MATERIALIZATION |
| D02_NO_REPLAY | two independent readbacks identical; 1 start (readback does not re-run the producer) | READBACK_STABLE_NO_REPLAY |
| D03_ARTIFACT_IS_NOT_THE_DISPLAY | `A\xFFB`: retained text `[65, 65533, 66]` while the artifact holds raw `0xFF` | CONSUMER_TEXT_PROJECTION_IS_NOT_THE_ARTIFACT |

**D-row classification: POSITIVE at fixture scope, with an explicit authority condition.**
Exact bounded producer-output materialization into a project-owned workspace artifact IS delivered by an
ordinary redirected command through the production supervised-process boundary, with independent
byte-exact readback. It is NOT an approval-free or read-only route: family A measured
`ask/host_mode_safe_only_fallthrough` (in-workspace destination) and
`ask/host_mode_all_opaque_authority_indeterminate` (mode ALL), and family E measured the same refusal with
real host path-authority evidence. The materialization therefore requires the **separate operator
approval** that the W02 pending card itself was waiting for. No new publisher, tool or permission was
created. `ARTIFACT=UNBOUND` (this artifact is a fixture artifact; an installed/VSIX artifact is
operator-owned and not produced here).

## Family E — authority / mutation discrimination (same producer, same evidence)

| key | decision | source | classification |
| --- | --- | --- | --- |
| E01_READ_ADMITTED | **allow** | host_mode_safe_only_rule | POSITIVE_READ_AUTHORITY |
| E02_SAME_PRODUCER_REDIRECT_REFUSED | **ask** | host_mode_safe_only_fallthrough | WRITE_REQUIRES_SEPARATE_AUTHORITY (destination not created) |
| E03_SYMLINK_ALIAS_OUTSIDE | ask | host_workspace_realpath_authority | ALIAS_REFUSED |
| E04_MISSING_EVIDENCE | ask | host_workspace_realpath_authority | MISSING_AUTHORITY_REFUSED |
| E05_STALE_BROADER_ROOTS | ask | host_workspace_realpath_authority | STALE_EVIDENCE_REFUSED |
| E06_REFERENCE_ADDS_NO_AUTHORITY | authorization surface keys = cwd, explicitAllowRules, explicitDenyRules, mandatorySeatbelt, mode, pathAuthorityEvidence, tempAuthorityEvidence, temporaryExternalCanonicalRoots, workspaceRoots — **no job/receipt/output/bytes field** | — | REFERENCE_IS_METADATA_NOT_WRITE_AUTHORITY |

Measured: an **admitted read observation does not imply write admission** (E01 allow vs E02 ask on the
identical producer and evidence); a canonical symlink alias cannot launder an outside operand; missing and
stale evidence are refused; and a terminal job reference/receipt has no field through which it could
confer write authority.

## Family F — snapshot scope

| key | observation | classification |
| --- | --- | --- |
| F01_SCOPE_DISTINCTIONS | `git diff` = unstaged only; `git diff --cached` = staged only (no `then-unstaged`); `git diff HEAD` = both tracked scopes but NOT the untracked binary; porcelain = `MM a.txt`, `?? untracked.bin` | SCOPES_ARE_DISTINCT_NOT_A_SNAPSHOT |
| F02_PATCH_ARTIFACT_IS_NOT_REVERT_AUTHORITY | a real `git -C <fixture-repo> diff HEAD` redirected to a patch artifact: 124 bytes, sha256 recorded; HEAD unchanged, index unchanged, patch has the unstaged hunk and NOT the untracked binary | PATCH_IS_NOT_A_COMPLETE_SNAPSHOT_AND_NOT_REVERT_AUTHORITY |

Measured: one patch (or one change count) is not a complete reconstructable snapshot — staged, unstaged and
untracked scopes are distinct and an untracked binary never appears in a diff. Capturing the patch
performed no revert: HEAD and the index are identical before and after. Content identity does not
authorize revert, and no atomic-snapshot claim is made over concurrent filesystem changes.

## Classification summary for W2

- C: measured; **raw retention unsupported** at the text-retention seam (recorded as an unsupported raw
  path, not a RED); exact raw bytes ARE preserved by the filesystem artifact route.
- D: **POSITIVE at fixture scope** (`EXACT_MATERIALIZATION` + independent readback), conditional on the
  separately authorized ordinary redirect route that policy classifies ASK. Not EXPORT_UNAVAILABLE; not an
  approval-free route.
- E: measured; read authority does not imply write authority; alias/missing/stale evidence refused;
  reference confers no authority.
- F: measured; scope distinctions and no-revert conservation.
- PRODUCTION_DELTA: **NONE** (no incumbent promise violated; no production file changed).
- Boundaries retained: manager-driven native terminal classes (B09/B10) remain CONTAINMENT_UNAVAILABLE;
  the encapsulated installed/VSIX host route (webview approval UI, extension-host write scope, native
  Seatbelt enforcement) is NOT exercised here and stays NOT_EXECUTED / UNBOUND.
