# ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: native FWL (`LEDGER_AUTHORITATIVE`)
ENTRY_HEAD: `70bdaef7377cb1eb1b04fca5457b715cbea03adc`
REVIEWED_HEAD: `df156c48dc19121625994670132bdb68d0974fc3`

TERMINAL DISPOSITION: **`PASS_EVIDENCE_LOCATION_IDENTITY_REPAIRED`**

## Question

Does the session-owned evidence location confer authority on the *identity* of a
session directory, or merely on the fact that some resolved path is somewhere under
the session-data directory?

**It conferred only containment — and four fixture-free counterexamples showed that
containment is not authority.** The repair conserves the exact session-bound
directory identity at the observation boundary.

## Scope

Bounded filesystem-authority repair of one production surface,
`apps/vscode/src/sdk/task-work-ledger/evidence-location.ts`. The accepted
verification-admissibility implementation, the malformed-grant repair, the existing
evidence-location interface (`sessionId` / `path` / live `roots()`) and the TWL
architecture are preserved. No scheduling change, no new permission subsystem, no
durable protocol, no retention service.

## W1 — the four counterexamples, reproduced at the reviewed head

Each was reproduced with the real `openTWLEvidenceLocation()` extracted from the
reviewed head, observing through the real `defaultVerificationDeps()` /
`verifyItemContract()`:

| Case | Reviewed-head outcome |
| --- | --- |
| **A** cross-session alias — `A.evidence` → symlink to `B.evidence` | `granted`; A's canonical root **equals B's**; the verifier reports **`verified`** on B's controlled artifact |
| **B** runtime-directory alias — `C.evidence` → symlink to an internal session directory | `granted`; internal runtime data acquires evidence authority; **`verified`** |
| **C** removed and replaced — remove the directory, keep the grant, symlink the pathname outside | `roots()` keeps returning the pathname; after retarget the verifier reports **`verified`** on a controlled artifact outside session data |
| **D** refusal mutates workspace — session data configured inside the audited workspace | `refused`, but `E.evidence` was **created first** inside the audited workspace |

## W2 — why containment was the wrong question

`isStrictlyInside(canonicalSessionsDir, realpath(candidate))` answers "is this path
somewhere under session data?". Three of the four defects follow directly:

1. `realpathSync` on the entry **follows the link**, so the canonical root is the
   *target's* root. Containment then holds — for the wrong session, or for an
   internal runtime directory.
2. `roots: () => [canonical]` froze the decision into a value. A grant is authority
   over a location *now*; a frozen string keeps authorizing a pathname that has
   since been removed or handed to somebody else, and the verifier canonicalizes
   the new target at read time.
3. `mkdirSync(candidate, { recursive: true })` ran before the refusal decision, so a

## The repair

`openTWLEvidenceLocation` now:

- computes the **canonical session-data directory once, without creating anything**
  (nearest existing ancestor + remainder), so `/tmp` → `/private/tmp` style aliases
  are honoured rather than refused;
- joins the ONE entry `<canonical parent>/<sessionId>.evidence` and proves the exact
  parent and exact entry name (an identity, not a descendant relation);
- **decides the audited-repository refusal before creating anything**;
- **refuses a symbolic link occupying the entry** — refuses the link instead of
  resolving it, which is what makes A and B impossible;
- captures the live **entry identity (device + inode, canonical pathname, still a
  directory, still not a link)** and re-establishes it on **every** `roots()`
  resolution, the actual observation boundary: removed / replaced / retargeted /
  unreadable ⇒ **no authority at all**;
- keeps restore working (reopening the identity rediscovers the same entry) and never
  relocates evidence.

### Established vs not established

Sequential replacement protection is established and tested: for each observation the
authority was re-established immediately before it. **Atomic filesystem confinement is
NOT claimed** — a rename racing between the identity check and the subsequent
`stat`/`read` is not eliminated, because that would require reading through an open
descriptor and the existing observation interface does not do it.

### Session deletion (inspected)

`sdk/packages/core/src/session/services/persistence-service.ts::deleteSession` removes
the session directory and its manifest-referenced files. The sibling
`<sessionId>.evidence` entry is not manifest-referenced, so it outlived the session.
The **existing** host seam `SdkTaskHistory.deleteSession`
(`apps/vscode/src/sdk/sdk-task-history.ts`) — which already runs on every session
deletion — now removes exactly that one entry via `removeTWLEvidenceLocation`. It
unlinks a link instead of following it and refuses to recurse into anything whose
canonical path is not the entry pathname.

## W3 — conservation and necessity

The existing evidence-location suite was extended from 8 to 17 tests (same file); all
predecessor tests and classifications are unchanged and pass:

- A, B, C, D RED at the reviewed head, GREEN after the repair;
- valid fresh directory; valid same-session rediscovery; cross-session isolation;
- legitimate canonical/platform alias of the configured session-data path;
- revoked authority: removal, retarget, and replacement by a different real directory;
- no repository mutation on refusal (existing and not-yet-existing session data);
- ordinary artifact creation + verification through the existing live grant;
- session-outlived cleanup (including link safety and target preservation);
- restore after cleanup (old grant stays revoked, fresh grant works).

**Bounded ablation** (link-following inspection, no link refusal, no canonical-entry
identity, frozen root list, creation before decision): the four counterexamples return
and six controls go RED. The identity correction is load-bearing.

## W4 — qualification

| Domain | Result |
| --- | --- |
| evidence-location suite | 17/17 |
| all TWL / evidence-location base suites | 24 files, 244 tests |
| host-verification domain (assurance, admissibility, conservation) | pass |
| connected evidence-location bridge witness + 2 TWL bridge suites | 9/9 |
| `check-types` (protos + tsc + compat + webview) | exit 0 |
| `check-types:c2-4-c-bridge` | one pre-existing ADDED diagnostic, identical with all ACT changes stashed — not caused by this ACT; baseline deliberately not refreshed |
| touched-file lint + format (biome) | clean |

No unrelated full-suite sweep. No VSIX packaged. **REC-06 acceptance remains
pending.** The failed-verification ownership investigation was not rerun or expanded.

## Limits of this claim

- Only sequential replacement is tested; concurrent-race confinement is not claimed.
- The inode-identity check assumes a filesystem that reports stable, distinct inodes
  (true for APFS/ext4). A filesystem reporting a constant inode would reduce the
  revalidation to type + canonical-path checks; this is stated, not papered over.
- No live dogfood session was run for this correction: it is a filesystem authority
  repair, qualified by executable receipts against the real production functions.

   refused configuration had already written to the workspace it refused.
