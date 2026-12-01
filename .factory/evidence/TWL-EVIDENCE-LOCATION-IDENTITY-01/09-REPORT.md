# ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01 — bounded filesystem-authority repair

- **PRIMARY_ITEM:** `EPIC-CLINEMM-IECR/REC-06`
- **ENTRY_HEAD:** `70bdaef7377cb1eb1b04fca5457b715cbea03adc`
- **REVIEWED_HEAD:** `df156c48dc19121625994670132bdb68d0974fc3` (ancestor of ENTRY_HEAD; the
  reviewed `evidence-location.ts` is byte-identical at both — see `00-source-identity.txt`)
- **Authority:** native FWL
- **Terminal disposition:** `PASS_EVIDENCE_LOCATION_IDENTITY_REPAIRED`
- **REC-06 is NOT accepted by this ACT.**

## W1 — reviewer counterexamples, reproduced against the reviewed head

`01-w1-red-against-reviewed-head.txt` runs the real `openTWLEvidenceLocation()` from
`git show REVIEWED_HEAD:...evidence-location.ts` and observes through the real
`defaultVerificationDeps()` / `verifyItemContract()`:

| Case | Reviewed-head outcome | Reproduced |
| --- | --- | --- |
| A — cross-session alias | `granted`; canonical root **equals session B's**; verifier `verified` on B's artifact | yes |
| B — runtime-directory alias | `granted`; internal session directory authorized; verifier `verified` | yes |
| C — removed + replaced | `roots()` keeps returning the pathname after removal **and** after retarget; verifier `verified` on a controlled artifact outside session data | yes |
| D — refusal mutates workspace | `refused`, but `E.evidence` was created inside the audited workspace first | yes |

`02-w2-ablation-necessity.txt` shows the same four outcomes with the identity
ingredients ablated from the repaired module, plus the suite going 6 RED.

## W2 — the bounded repair

`apps/vscode/src/sdk/task-work-ledger/evidence-location.ts` now conserves the
**session-directory identity** instead of asking a containment question:

1. the entry is the exact `<canonical sessions dir>/<sessionId>.evidence` — exact canonical
   parent, exact session-bound entry name (never "some descendant");
2. a **symbolic link occupying the entry is refused** (`evidence_location_is_symbolic_link`).
   The link is refused, not resolved — that is what makes A and B impossible;
3. the **audited-repository decision precedes any creation**, so a refusal creates nothing
   and cannot mutate the workspace it refused;
4. the grant carries the live **entry identity (device + inode)** and re-establishes it on
   every `roots()` resolution — the actual observation boundary. Removed, replaced,
   retargeted, linked or unreadable → **no authority at all**;
5. a legitimate platform alias in the configured session-data path (`/tmp` → `/private/tmp`)
   is canonicalized, never refused and never relocated;
6. legitimate restore still works: reopening the same identity rediscovers the same entry,
   and a fresh grant is issued for it.

No new permission subsystem, no durable protocol, no retention service, no relocation. The
existing `pathWithinRoots` / `resolveRealPath` artifact-containment checks are untouched.

**Established vs not established.** Point (4) closes *sequential* replacement: the authority
for every observation was re-established immediately before it. It does **not** establish
atomic filesystem confinement — a rename racing between the identity check and the
subsequent read is not eliminated by this design (that would require reading through an open
descriptor, which the existing observation interface does not do). Only sequential
replacement protection is claimed, and only that is tested.

### Session deletion (inspected, not assumed)

`sdk/packages/core/src/session/services/persistence-service.ts::deleteSession` removes the
session directory and the manifest-referenced files. The sibling `<sessionId>.evidence`
entry is **not** manifest-referenced, so it survived session deletion. The existing host
lifecycle seam (`SdkTaskHistory.deleteSession`, `apps/vscode/src/sdk/sdk-task-history.ts`)
— which already runs on every session deletion — now calls
`removeTWLEvidenceLocation({ sessionId, sessionsDir: resolveSessionDataDir() })`. That helper
removes only the one session-bound entry, unlinks a link instead of following it, and
refuses to recurse into anything whose canonical path is not the entry pathname.
See `08-session-deletion-and-cleanup-seam.txt`.

## W3 — conservation and necessity

The existing suite was extended (8 → 17 tests, same file):

- A, B, C, D counterexamples — RED at the reviewed head, GREEN after the repair;
- valid fresh directory; valid same-session rediscovery; cross-session isolation;
- legitimate canonical/platform alias; revocation by removal, by retarget and by identity
  replacement; no repository mutation on refusal (two configurations);
- ordinary artifact creation + verification through the existing live grant;
- session-outlived cleanup, including link safety and target preservation;
- restore after cleanup (old grant stays revoked, fresh grant works).

Predecessor tests and classifications are preserved: the original 8 tests pass unchanged.

## W4 — qualification

| Domain | Result | Evidence |
| --- | --- | --- |
| evidence-location suite | 17/17 pass | `03-w1-green-after-repair.txt`, `04-twl-suites.txt` |
| all TWL/evidence-location base suites | 24 files / 244 tests pass | `04-twl-suites.txt` |
| host-verification domain (`host-assurance-authority`, admissibility, conservation) | pass | `04-twl-suites.txt` |
| connected evidence-location bridge witness (+ 2 TWL bridge suites) | 9/9 pass | `05-connected-witness-bridge.txt` |
| `check-types` (protos + tsc + compat + webview) | exit 0 | `06-typecheck.txt` |
| `check-types:c2-4-c-bridge` | 1 pre-existing ADDED diagnostic, **identical with all ACT changes stashed** — not caused by this ACT, baseline deliberately not refreshed | `06-typecheck.txt` |
| touched-file lint + format (biome) | clean | `07-lint.txt` |

No unrelated full-suite sweep was performed. No VSIX was packaged.

## Scope note

The failed-verification ownership investigation was neither rerun nor expanded here.
