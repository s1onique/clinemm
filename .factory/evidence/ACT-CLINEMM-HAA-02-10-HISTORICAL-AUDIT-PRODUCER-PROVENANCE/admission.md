# ACT-CLINEMM-HAA-02-10 — Admission and custody

## Identities

| Field | Value |
| --- | --- |
| ACT_ID | ACT-CLINEMM-HAA-02-10 |
| Title | Historical Audit Producer Provenance |
| Epic | HAA-02 — Durable admission and effect recovery |
| Predecessor | ACT-CLINEMM-HAA-02-09, D1 HAA02_09_PASSIVE_ADMISSION_REPRESENTATION_SOURCE_QUALIFIED (accepted, candidate scope only) |
| Repository | /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review |
| Origin | git@github.com:s1onique/clinemm.git (sanitized, expected) |
| Branch | main |
| ENTRY_HEAD | 53b7c01fdc912edebe08d9c0ed74878f5cb667b9 |
| ENTRY_TREE | d415125c1f0be22d2ca6ac69020afe9c2f9772c2 |
| SUBJECT_HEAD | 53b7c01fdc912edebe08d9c0ed74878f5cb667b9 (unchanged source; evidence-only ACT) |
| SUBJECT_TREE | d415125c1f0be22d2ca6ac69020afe9c2f9772c2 |
| Production delta | NONE |
| Operational delta | NONE |

Entry custody: tracked/staged tree clean at ENTRY_HEAD (only the fresh ACT evidence
root untracked), no active Git operation (MERGE_HEAD / CHERRY_PICK_HEAD / REVERT_HEAD /
BISECT_LOG / rebase-merge / rebase-apply all absent), no stashes, single worktree
(main). No fetch / recreate / backfill / prune performed. Receipt:
`raw/00-entry-custody.txt`.

This is an evidence-only, read-only provenance investigation. **No source file was
changed and no witness was added** (W1 eligibility failed — see `source-inventory.md`
and `conclusion.md`). SUBJECT_HEAD equals ENTRY_HEAD.

## Predecessor custody (preserved, frozen bytes)

Frozen evidence roots verified against their own `SHA256SUMS`
(`raw/01-predecessor-custody.log`):

| Root | Files OK | MISMATCH/MISSING |
| --- | --- | --- |
| HAA-02-09 (passive admission-evidence representation) | 15 | 0 |
| HAA-02-08 (admission-evidence contract + formal qualification) | 15 | 0 |
| HAA-02-07 (runtime admission-evidence discriminator) | 15 | 0 |
| HAA-02-06 (durable admission evidence) | 14 | 0 |
| HAA-02-05-C1 (presentation transport/attribution conservation) | 13 | 0 |
| HAA-02-05 (explicit indeterminate outcome presentation) | 15 | 0 |
| HAA-02-04 (indeterminate-effect evidence contract) | 11 | 0 |
| HAA-02-03 (runtime-produced transcript persistence correspondence) | 12 | 0 |
| HAA-02-02 (persisted transcript readback correspondence) | 13 | 0 |
| HAA-02-01 (durable admission/effect-recovery production recon) | 12 | 0 |
| HAA-01-C2 (composite decline/stop/result correlation) | 13 | 0 |
| HAA-01-C1 (approval revision/dispatch correspondence) | 17 | 0 |
| HAA-01 (tool-call authority production seam witness) | 12 | 0 |

13 roots, 177 files OK, 0 MISMATCH, 0 MISSING. Predecessor bytes unchanged.

## Historical object / source comparison limitation (no ancestry gate invented)

The HAA-02-09 task hints named ENTRY_HEAD `9e09ba9…`, SUBJECT_HEAD `4bba69a…` /
tree `521d2b4…`, FINAL_HEAD `1c7ea4f…` / tree `6c2fdff…`. The actual branch tip is
HEAD `53b7c01f…` / tree `d415125c…` (commit "ACT-CLINEMM-HAA-02-09: evidence root …"),
with the HAA-02-09 subject as its parent `fd0584bd…` / tree `744a8d74…`. The hint
objects are present in the Git object store but FINAL_HEAD `1c7ea4f` is **not** an
ancestor of HEAD and the trees differ — the branch was reconstructed/rebased after
HAA-02-09 was authored. Per the ACT this is recorded as a **comparison limitation**,
not an ancestry gate; predecessor integrity rests on the verified `SHA256SUMS` above.
Receipt: `raw/02-historical-object-comparison.txt`.

HAA-02-05/C1, 06, 07, 08 and 09 remain closed as scoped. HAA-02-08's ghost model and
HAA-02-09's test-only candidate are preserved unchanged and are **not** treated as
production provenance by this ACT.

## Selected passive boundary — INELIGIBLE (W1 outcome)

W1 evaluated the incumbent passive audit/history sources (full inventory in
`source-inventory.md`). **No eligible source** satisfied all four eligibility edges:
(a) supportable producer identity **and** event semantics for an occurrence-specific
historical admission-decision fact, (b) an actual test-owned previously recorded
artifact produced by that producer, (c) a safe read-only path, and (d) independently
correspondable observation evidence.

Because eligibility fails, W2 (single passive provenance witness) is **NOT EXECUTED**
(witnesses H0–H5 retain source-only facts, see `witness-matrix.json`) and the ACT
proceeds directly to the W3 closure path. No substitute synthetic source, no runtime
instrumentation, no forced writes and no regenerated records were used to obtain D1.

## Bounded authorization (what was done / not done)

Authorized and performed: read incumbent audit/readback/diagnostic source and tests
(`apps/vscode/src/sdk/v2-capture.ts`, `sdk-interaction-coordinator.ts`,
`SdkController.ts`, `v2-capture*.test.ts`, HAA-01-C2 audit test,
`tools/factory/capture-approval-specimen.py`); inventory of existing retained capture
artifacts under `.factory/evidence/**` (structure/counts only, minimized); verify
predecessor custody; run the two mandatory gates; produce consolidated HAA-02 closure
evidence.

**NOT done (out of scope):** no production runtime, audit emission, persistence
trigger, writer, schema, approval/revalidation, execution authority, controller,
orchestration, scheduling, restoration or UI change; no new journal, durable admission
barrier, operational evidence publisher, runtime observer/hook, policy engine,
production adapter or new candidate representation; no model-driven execution, real
command, provider/network tool target, MCP, live session, credentials, destructive
test, crash/restart injection; no retry/replay/continuation/recovery/resumption or use
of historical evidence as current operational permission; no fabrication of historical
evidence; no external export of real logs; no new proof/mutation campaign.
Production delta: **NONE**; operational delta: **NONE**.

## Scope freeze

Permitted paths: this ACT evidence root only. Fixture isolation: no writes outside the
evidence root; no `~/.cline` ambient store touched; no host permission broadened.
