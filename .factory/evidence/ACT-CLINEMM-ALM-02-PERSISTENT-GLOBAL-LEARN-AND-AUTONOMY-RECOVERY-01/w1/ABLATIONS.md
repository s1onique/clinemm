# W1 — one-site ablations (executed, restored byte-identically)

Date: 2026-12-30 · repaired subject `0c1c0d613` (impl `f660ca702` + witness/import fix)
All three ablations were applied to my own committed bytes only, observed, and
restored with `git checkout HEAD -- <path>` (byte-identical to the committed blob).

## (a) persistence-restore omitted

Site: `apps/vscode/src/sdk/session-auto-approval.ts` → `setGlobalLearnPreference`
(the acknowledged enable is not stored in `globalLearnEnabled`).

Run: `alm02.w1.global-learn.test.ts` → **3 failed** with the intended assertions:

| Test | Observed failure |
| --- | --- |
| R1 | `expected 'none' to be 'all-learn'` (pre-task override not restored) |
| R2 | `expected false to be true` (fresh owner cannot bind the next task) |
| R3 | `expected undefined to be defined` (no Learn token to revoke) |

Restored; GREEN rerun: 3/3 passed.

## (b) automatic per-task binding omitted

Site: `apps/vscode/src/sdk/alm01c1.learn-admission.ts` → the optional
`ensureCurrentLearnBinding` host bridge is not awaited.

Run: `alm02.w1.host-binding.test.ts` → **1 failed (H2)** with the intended assertion:

* H2 `AssertionError: expected false to be true` — the eligible discretionary ASK
  is NOT admitted when the automatic binding is skipped (no current binding ⇒
  ordinary policy). H1/H3/H4 (which call the resolver directly) still pass.

Restored; GREEN rerun: 4/4 passed.

## (c) generation revalidation omitted

Site: `apps/vscode/src/sdk/session-auto-approval.ts` → `isLearnConsentTokenValid`
drops the `boundAuthorityGeneration === token.generation` equality.

Run: `alm02.w1.host-binding.test.ts` → **1 failed (H3)** with the intended assertion:

* H3 `AssertionError: expected true to be false` — a token captured BEFORE a
  scope re-bind (generation advanced) is wrongly accepted as still valid.

Restored; GREEN rerun: `alm02.w1.global-learn.test.ts` 3/3 + `alm02.w1.host-binding.test.ts`
4/4 = **7 passed**.

## Boundary of this evidence (honest)

* The ablations are one-site source ablations exercised by the two ALM-02
  witnesses; they are not the W3b 12-mutant formal campaign.
* `git status --short` after the final restore lists only the untracked ACT
  evidence directory — no tracked delta, no source drift.
* Still NOT observed and therefore NOT claimed: a durable `StateManager`
  round-trip of the persisted global preference across a reconstructed host
  against real persisted bytes (W2 P03), and an instrumented first-call ordering
  witness between the tool callback and the post-start consume seam.
