# ALM-02-C1 W2 — effective activation / implicit ALL (STATUS: P0-B RED reproduced, repair GREEN, ablations complete)

## P0-B — REPRODUCED (real production seam)

Witness: `apps/vscode/src/sdk/__tests__/alm02c1.w2.effective-activation.test.ts`
Run on W1-repaired bytes (job `cmd_my9d9jxsk5w3l2nk`): 3 tests, 1 failed, 2 passed.

* `P0-B: an UNSUPPORTED Learn route under global ON keeps the ordinary policy (no implicit ALL)` — **FAILED** at `expect(observed.allAuthority).toBe(false)` (received `true`).
  * Setup: real `SessionAutoApprovalStore`, `setGlobalLearnPreference(true)`, `peekArmed()===all-learn`, `consumePendingOverride(SESSION)`. Route deliberately UNSUPPORTED: `getLearnEnvelopeBinding(SESSION) === undefined` (no resolved envelope/backend), so the incumbent Learn receiver would refuse admission.
  * Observed authority under the global bit alone: `isAllAuthorityOverride("all-learn") === true`, `resolveEffectiveHostMode(ORDINARY_BASE, "all-learn") === "all"`, `resolveEffectiveAutoApproval` widens `readFiles/editFiles/browser/MCP` and `executeAllCommands: true`, `isYoloSessionRequested === true`, and `resolveSessionHostAuthorization(baseAuth, "all-learn")` returns `mode: "all"`.
  * Without the global preference (ordinary policy, same ordinary base) the authority is `manual` / all-disabled. **The permission and completion authority changed solely from the global bit on a non-applicable route — implicit ALL.**
* `P0-B conserved: an independently selected ordinary ALL stays ALL with global Learn OFF` — PASSED.
* `HOME: the persistent preference is selectable before any task exists` — PASSED.

## Source sites that cause it (all real, unchanged ALM-02 bytes)

* `apps/vscode/src/sdk/session-auto-approval.ts`:
  * `consumePendingOverride` (`this.current = globalLearn ? LEARN_OVERRIDE : armed`) binds `all-learn` whenever the global preference is ON — independent of any resolved route/capability/envelope;
  * `peekArmed()` returns `LEARN_OVERRIDE` whenever `globalLearnEnabled`;
  * `isAllAuthorityOverride` treats `all-learn` identically to `all`;
  * `resolveEffectiveHostMode` / `resolveEffectiveAutoApproval` / `isYoloSessionRequested` / `resolveSessionHostAuthorization` all project ALL authority from that predicate.
* `apps/vscode/src/sdk/SdkController.ts` `buildSdkControllerResolveHostAuthorization` composes `resolveSessionHostAuthorization` + `stripRequiresApproval` whenever `isAllAuthorityOverride(getOverride(sessionId))` — i.e. for `all-learn` too.
* `ensureGlobalLearnBinding` is the only applicability check and it runs independently of the already-projected authority; when no envelope digest exists it simply returns without binding, leaving the ALL projection in place.

## REPAIR (P0-B) — GREEN (real production seam)

The global preference is now bound to the session as a PREFERENCE (visible via
`isGlobalLearnEnabled()` / `isGlobalLearnSelectedForSession()`), while the
effective override stays at the ordinary underlying policy until the current
route/envelope applicability is established and a resolved envelope binds.

Smaller causal sites (all in the allowed global-Learn activation surface):

* `session-auto-approval.ts` `consumePendingOverride`: `this.current` starts at
  the ordinary underlying policy (`armed`), never at `all-learn` from the
  global bit alone.
* `session-auto-approval.ts` `peekArmed()`: reports only the incumbent
  one-shot ordinary arm (`"none"` when nothing was armed) — no pre-task ALL.
* `session-auto-approval.ts` `rebindGlobalLearnEnvelope`: after a resolved
  envelope binds, promotes `current = LEARN_OVERRIDE` and bumps the authority
  generation (invalidating any token/authority captured under ordinary policy).
* `session-auto-approval.ts` `isGlobalLearnSelectedForSession`: explicit
  "preference selected for this session" fact distinct from effective override.
* `SdkController.ts` `ensureGlobalLearnBinding`: keys on
  `isGlobalLearnSelectedForSession` (not `getOverride === LEARN_OVERRIDE`,
  which could never resolve the applicability promotion depends on).
* `SdkController.ts` `buildSdkControllerEvaluateCommandToolApproval`: awaits
  `options.learnAdmission.ensureCurrentLearnBinding()` BEFORE
  `options.resolveHostAuthorization(...)` so a supported route promotes Learn
  before host authority is composed; an unsupported route promotes nothing and
  composes the ordinary policy byte-identically.

Witness results after repair (real store + real pure authority projection +
predecessor ALM-02 panel/host-binding/persistence/global-learn):
39/39 GREEN (W1 5, W2 witness 4, predecessor roster 30).
Post-restore run of the two affected files (`alm02c1.w2` + `alm02.w2.panel`,
job `cmd_my9dgu727dygq7mf`): 21/21 GREEN.

Predecessor assertions that observed an effective `all-learn` override or a
Learn token BEFORE any envelope binding encoded the superseded implicit-ALL
semantics (the defect being repaired). They were updated to the C1 contract
(preference visible pre-task; effective override only after applicability
promotion); each edit is marked `C1 (P0-B)` in place.

## NECESSITY ABLATIONS (one-site, restored byte-identically)

* Ablation (a) — revert the pre-applicability projection:
  `this.current = globalLearn ? LEARN_OVERRIDE : ...` in
  `consumePendingOverride`. Intended RED: `alm02c1.w2` 2/4 failed
  (`P0-B: UNSUPPORTED route ... no implicit ALL` -> getOverride `all-learn`;
  `P0-B supported route ...` -> effective before applicability). Restored
  byte-identically; post-restore GREEN (21/21).
* Ablation (e) — disable the ordering site (no `ensureCurrentLearnBinding`
  before `resolveHostAuthorization`). Intended RED: predecessor panel `P01`
  failed — supported route published 1 approval card instead of 0 (Learn lost
  because applicability was not promoted before authority capture). Restored
  byte-identically; post-restore GREEN (21/21).

## P1-C — active-task activation (REPRODUCED, REPAIRED, GREEN)

Defect observed on the repaired P0-B bytes: `setGlobalLearnPreference(true)`
did not select the preference for an ALREADY ACTIVE session — `boundLearnFromGlobal`
stayed `false`, so `ensureGlobalLearnBinding` returned early and enabling on a
live task never became effective without a task restart.

Fix (`session-auto-approval.ts`, `setGlobalLearnPreference` enable branch): if a
session is bound (`currentSessionId !== undefined`), the binding is not already
Learn-from-global, and the current override is not an explicit per-task Learn
selection, set `boundLearnFromGlobal = true` and remember
`ordinaryUnderlying = current` — the effective override is NOT changed; it
still waits for applicability resolution + envelope binding (P0-B).

Witness (real `updateSettings` RPC over `ClineFileStorage` +
`applyGlobalApprovalLearningPreference` + real `ensureGlobalLearnBinding`):
`alm02c1.w2.effective-activation.test.ts` "P1-C active task ...":
active task under ordinary ALL → RPC enable (durable bytes true, preference
selected, override still `all`) → `ensureGlobalLearnBinding` promotes to
`all-learn` with a generation bump and a defined binding (same live session, no
restart, no per-task confirmation) → RPC disable restores `all` and clears the
binding → RPC re-enable promotes with a FRESH generation → a new session id
consume isolates the old owner (`getOverride(old) === "none"`; new session
awaiting its own applicability).

Necessity ablation: disable the enable-branch session selection → intended RED
(`isGlobalLearnSelectedForSession` false; job `cmd_my9diu8b13iyagpn`); restored
byte-identically; post-restore GREEN 5/5 (job `cmd_my9dj5pvrnp6248l`).

## P0-D — stale request across awaits: NOT_REPRODUCED (conservation witness)

Deterministic hold (deferred promise) inside the REAL
`provider.resolveEffectiveEnvelope` of `composeLearnAdmission`, with the
original request's session/generation/token captured before the hold:

1. stale owner — new active session + `consumePendingOverride` on the new
   session during the await → `admitted=false`, no occurrence, registry empty,
   new owner override `none` (the old request neither executes on the new owner
   nor attaches its token to it).
2. OFF during await → `admitted=false`, no record. Positive control: a
   completed admission revalidates `admissionRevalidation() === true`, and an
   OFF after admission but before spawn makes it `false` (stale generation
   refused at the final start guard).
3. mixed batch — eligible entry admitted with its own occurrence; hard-DENY
   non-applicable entry refused with NO occurrence; registry length 1; the
   global preference is not relabelled as per-entry state.

The incumbent ALM-01/ALM-02 guard (consent token captured pre-await,
generation + envelope revalidation after the await, synchronous
`admissionRevalidation` at the receiver) already holds on the repaired bytes.
No speculative guard change was made. Witness 8/8 GREEN (job
`cmd_my9dk34oysu28nyi`).

## Status projection — truthful on the incumbent surface

`AutoApproveBar.tsx` already distinguishes, from host-derived facts only:

* preference ON/OFF — host state `clinemmApprovalLearningEnabled`
  (durable-truth hydrated; the bar never shows ON unless a durable write
  succeeded);
* effective applicability — `isSessionLearn` keys on the session override
  `all-learn` bound to the current task, which (after the P0-B repair) exists
  only after envelope binding; otherwise the preference ON renders
  "LEARN — global (selected, inactive for this task)"; the ordinary ALL arm
  still renders "ALL — this task" first;
* pending/failed persistence — with the W1 repair there is no durable pending-ON
  state: ON is acknowledged only after the durable write, and a failed write
  throws an RPC error and reconciles the cache to the last durable value (retry
  through the same path). No new wire/proto field is required.

## Conservation mapping (inherited ALM-02/ALM-01 witnesses, re-run GREEN)

* ambient preference not settable by model/task text/tool response — the only
  ingress is `updateSettings` → `applyGlobalApprovalLearningPreference`;
  `setOverride(..., all-learn)` without a live session is refused by
  construction (no pre-arm of learning consent);
* hard DENY / unsupported route / missing backend / unavailable reservation /
  duplicate occurrence / neutral ALLOW / protected DENY — predecessor panel
  N05, N06, N07, N08, F03, F04 re-run GREEN;
* mandatory sandbox obligation, shadow verdict independence and
  record-before-suppression — unchanged incumbent ALM-01/ALM-02 evidence and
  the F01/panel rows (`learnRecords`, `mandatorySeatbeltExecution`,
  `decisionSource` preserved);
* legacy strings and structured argv — untouched classifier/corpus (no
  classifier/capability/corpus change in this ACT's delta).

## Final roster (current bytes)

W1 durable-preference 5 + W2 witness 8 + predecessor ALM-02 roster 30. GREEN on
the current bytes (see checkpoint evidence and root `SHA256SUMS`).

## Evidence manifest supersession

The root `SHA256SUMS` was rewritten to the CURRENT digests: the W1 test file
digest changed because W2 updated its superseded implicit-ALL assertions
(`peekArmed`/`getOverride` before applicability), and W2 source/test/evidence
members were added. The historical W1 report bytes are unchanged.

Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (real store + real pure authority projection). No live model, no OS start, no receiving-chain execution in this W2 step yet.

## P0-E — residual P0-B defect found later by the W4 correspondence witness (REPRODUCED, REPAIRED, GREEN)

Found while authoring the real-seam correspondence witness (N05.no-backend):

* RED (before repair): on a SUPPORTED route with the sandbox backend
  UNAVAILABLE, the real `resolveLearnEffectiveEnvelope` returns an envelope
  that still carries `identity.digest` with `backendAvailable:false`.
  `ensureGlobalLearnBinding` bound on any non-empty digest → effective override
  `all-learn` (implicit ALL via `resolveSessionHostAuthorization`) while Learn
  admission refused (`backend_unavailable`). Real resolver shapes observed:
  unsupported route → `{supportedRoute:false, backendAvailable:false}`, no
  identity; supported + unavailable backend → envelope with identity and
  `backendAvailable:false`.
* REPAIR (smallest seam, `apps/vscode/src/sdk/SdkController.ts`
  `ensureGlobalLearnBinding`): bind/promote only when
  `envelope.supportedRoute === true && envelope.backendAvailable === true` and
  a non-empty digest exists. Post-repair `SdkController.ts` sha256
  `61ab26d8db51915ab85c84c110ea1cdb904d06b4cf8405e8d94ef16c93b681ee`.
* Necessity ablation (one site): removed ONLY those two guard lines → witness
  1 failed / 19 passed — `N05.no-backend` override `all-learn` (expected
  `none`), row not emitted; restored byte-identically (same digest) → 20/20
  GREEN, 22 rows, N05.no-backend `{override:"none",binding:false,
  learnAdmitted:false,starts:0}`.
* Formal model renewed for this invariant (v2 `Promote(s, applicable, digest)` +
  `L5_NonApplicableRoutePromotesNothing`; see W4-STATUS.md / W4-MUTANTS.md,
  mutant M05 reproduces exactly this defect). The W2 roster/evidence above was
  captured before P0-E; the final committed-subject rerun of the full roster is
  a W5 obligation.
