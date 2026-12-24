# Q2 — Q2a/Q2b corrected temporal witnesses (closure)

Test-only witness file added in the new committed subject:
`apps/vscode/src/sdk/sdt06c2c1.continuation-temporal.witness.test.ts`
(5 tests). PRODUCTION_DELTA = NONE — `apps/vscode/src/sdk/git-history-inspection.ts`
and `apps/vscode/src/sdk/repository-inspection-tool.ts` are byte-unchanged.

Command (executed): `cd apps/vscode && bunx vitest run
src/sdk/sdt06c2c1.continuation-temporal.witness.test.ts --reporter=verbose`
-> **exit 0, 5 passed (5)**, Test Files 1 passed (1).
Raw log: `continuation-temporal.witness.log`.

## Q2a — HEAD pin conserved DURING the outstanding operation

Gap in C2-C1: the predecessor witness
(`sdt06c2c1.registered-composition-gap.witness.test.ts`, "RETAINS the pin across
a later ref movement") moved the ref AFTER the operation had returned and then
re-read the already-returned value — a static-result conservation witness.

What is now actually observed (label: **REAL_PRODUCTION_SEAM**), one original
`runGitHistoryInspection` operation, `mode: history`:

1. original admission and the once-only pin capture
   (`rev-parse --verify --quiet HEAD`, invocation 2) return;
2. a **benign fixture ref-state change** happens INSIDE the outstanding
   operation: `git update-ref refs/heads/main <existingSideCommit>`. The
   target commit already existed before admission, so the move creates **no
   new object and no new storage directory**;
3. `gitStoragePerimeterIntact(...)` is observed `true` AT the move and after —
   the admitted storage identity was conserved, so this is a genuine
   same-identity ref move and **not** a changed-storage context refusal;
4. subsequent eligible receiving actions occur (real invocation count > 2);
5. the operation returns; an INDEPENDENT later fixture observation
   (`git rev-parse HEAD`) shows the moved ref.

Observed event order (asserted):
`pin-capture-invocation-returned` -> `benign-ref-move-during-outstanding-operation`
-> `operation-returned`.

Asserted result: `status=complete`; `capturedHead === pinCommit` (the ORIGINAL
pin — no recapture); chain head `commits[0] === pinCommit`; the moved-to commit
is absent from the chain; `authorityApplied === true`;
`invocationCount === actual invocations`.

## Q2b — loss → healthy later observation → no revival, within ONE operation

Gap in C2-C1: `f5-loss-latched-despite-recovery` restored healthy storage and
ran a NEW successful operation AFTER the refused operation had already
returned.

What is now actually observed (label: **REAL_PRODUCTION_SEAM**), ONE original
operation through the actual registered tool continuation
`runInspectGitHistoryToolRequest` (kernel + final publication boundary):

Order asserted (finite, for the one operation):
`loss-observed-on-receiving-boundary` -> `storage-healthy-at-publication-boundary`
-> `operation-returned`.

1. **original admitted binding and permissible actions** — the admission invoke
   runs (real invocation 1);
2. **observed loss** on the receiving/continuation boundary — the storage object
   at the SAME pathname is replaced by a DIFFERENT filesystem object, so the
   original `dev`/`ino` identity is lost and the incumbent transition latches an
   authority loss;
3. **later independently observed healthy premise while the original operation
   remains outstanding** — the ORIGINAL admitted storage object (its original
   filesystem identity) is restored at the ACTUAL final publication boundary
   (outer gate `usable(authorizedRoot)`, path-call 2, i.e. AFTER the kernel
   returned and BEFORE the storage observation is re-consumed), and
   `gitStoragePerimeterIntact(...)` is independently observed **true** there;
4. **no revival and no follow-on protected dispatch** — the real receiving
   action count is exactly **1**;
5. **refusal with suppression** — `status=refused`,
   `reason=authority_unavailable`, `invocationCount=0`,
   `capturedHead=undefined`, `rows=0`, `rowCount=0`, `scopeComplete=false`.

R2 conservation: an earlier allowed ACTUAL invocation coexists with a returned
zero counter (`actual=1`, `reported=0`) — the two remain independent.

### Explicit composition premise (what is real vs composed)

The kernel's `settleAuthority()` returns `true` immediately once
`state.authorityLost` is set, so the kernel **intentionally short-circuits** and
does NOT consult the healthy later observation again. No diagnostic side effect
was added to pretend otherwise. The absorption property is therefore
established as an explicitly labelled **composition** on the frozen pure
transition the kernel uses (`stepGitHistoryDiscovery`), with the real host
ceilings:

- an admissible healthy event before the loss is admitted (invocations 1);
- `{ kind: "authority_loss" }` latches (`authorityLost` true, admitted false);
- a later otherwise-admissible event is ABSORBED — `admitted=false`, state
  byte-equal to the latched state, invocations stays 1, `authorityLost` stays
  true;
- a second `authority_loss` is idempotent.

Real: (a) the observed latch/no-follow-on behaviour of the actual receiving
seam, (b) the independently observed healthy premise at the actual publication
boundary within the outstanding operation. Composed: (c) the frozen
transition's absorption of a later event after a loss. No synthetic-as-live
promotion.

## Labels and limits

| Premise | Class |
| --- | --- |
| Q2a pin conservation during the outstanding operation | REAL_PRODUCTION_SEAM |
| Q2b loss + healthy publication-boundary observation + refusal | REAL_PRODUCTION_SEAM |
| Q2b absorption after a latched loss | explicitly composed premise on the frozen transition |

No hard wall-clock, OS snapshot or race-freedom claim is made; these are
bounded cooperative semantics over disposable fixtures under `os.tmpdir()`.

PASS: both exact temporal gaps closed on actual incumbent seams or explicitly
valid finite composition; no new runtime mechanism; production delta NONE.
