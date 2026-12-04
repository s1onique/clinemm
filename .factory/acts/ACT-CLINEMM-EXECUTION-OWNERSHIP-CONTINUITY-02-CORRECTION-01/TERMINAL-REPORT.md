# TERMINAL REPORT — ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01

## A. Disposition

**`EXECUTION_OWNERSHIP_CONTINUITY_SOURCE_QUALIFIED_LIVE_PENDING`**

**Lifecycle qualification (W1):** `DEFERRED_OWNERSHIP_LIFECYCLE_QUALIFIED`

**Historical incident classification (unchanged, independent):**
`ORIGINAL_INCIDENT_MECHANISM_CONSISTENT_BUT_UNPROVEN`

`EXECUTION_OWNERSHIP_CONTINUITY_LIVE_QUALIFIED` is **not** claimed; no live witness was
executed. The predecessor ACT's disposition is preserved and extended, not overwritten.

---

## B. What this correction established

The predecessor (EOC02) proved a single decision: at the `done`-without-terminal-response
boundary a RUNNING job with an **unattributable** owner must not license
`awaiting_followup`. That left one unproven question — whether retaining ownership
actually **discharges** later, or silently strands the turn. That question is now answered
executably, and answering it exposed one more hole at the *other* end of the same
lifecycle.

| Result | Evidence |
|---|---|
| Deferred responsibility is admitted, then settles through the EXISTING terminal-idle authority to exactly one valid disposition | `EOC02-C01-LIFECYCLE` (passes on the entry tree) |
| Site A could release ownership while another UNATTRIBUTABLE job was still running (reachable via the documented multi-job start-signal-drop ordering) | `EOC02-C01-ADVERSARIAL` — executable RED on the entry tree |
| That hole is closed by one bounded term at that single boundary, marker preserved | `W1-DEFERRED-LIFECYCLE-RECEIPT.md` §E |
| Unrelated-session behaviour is conserved | `EOC02-C01-CONSERVATION-UNRELATED-SESSION` + BTCONT01 family |

## C. Production delta (this correction)

One term, at Site A only, in `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`:

```ts
const unattributableRunningJob = (this.options.getActiveJobOwnershipSnapshot?.() ?? []).some(
    (job) => job.state === "running" && job.ownerSessionId == null,
)
if (unattributableRunningJob) { /* warn + return, deferred marker PRESERVED */ }
```

Reads the EXISTING authoritative active-map projection; no new state, no new wire field, no
polling, no timer, no forced provider request, no competing continuation registry, no
second decision-maker. A job provably owned by a different session is still excluded.
Cumulative file delta: **`+93 / −1`** (predecessor `+49/−1` + this `+44/0`).

**Preserved authorities (unchanged):** Site B / LHOWA01 predicate semantics, containment
classifier, cancel fence, completion barrier, `notify=false` marker semantics, epoch /
task / session invalidation, TWL policy.

## D. Executable evidence (all genuine exit statuses)

| Gate | Result |
|---|---|
| `EOC02-C01` lifecycle+adversarial+conservation | **3 passed (3)**, exit 0 (post-repair) |
| `EOC02-C01-ADVERSARIAL` on the entry tree | **exit 1**, `expected 'awaiting_followup' not to be 'awaiting_followup'` |
| Original EOC02 witnesses | **4 passed (4)**, exit 0 |
| BTCONT01 terminal continuation | **10 passed (10)**, exit 0 |
| BCAFG01 guard family | **5 passed** (file level) |
| `src/sdk/SdkController.test.ts` (controller composition) | **44 passed (44)**, exit 0 |
| Post-commit combined re-run on the committed tree | **17 passed (17)**, exit 0 |
| `bun x tsc --noEmit` (direct, exit captured, **not** piped) | **`TSC_EXIT=0`**, 0-byte log |
| `bun run verify:repository-hygiene` (security gate) | **exit 0** — 15941 tracked paths, 0 ephemeral root fixtures |
| `leamas ledger validate` | **`ledger validation PASSED`** |
| Pre-existing `bcnt01` failures | **13 failed / 11 passed**, failure set **IDENTICAL** with and without this ACT's production change ⇒ not ACT-owned, deliberately not repaired |
| Installable artifact build | **`PKG_EXIT=0`** |
| Live (in-extension) | **`NOT_EXECUTED`** |

## E. Exact-head identity

| Property | Value |
|---|---|
| `ENTRY_HEAD` | `b0a59c771354b67d53a877803c1e2d9ccb8e1e79` |
| `SUBJECT_HEAD` (packaged source HEAD) | `06860d3c478fb3149d60b79d4f2fa91a7908e95a` |
| Source tree | `1f0abc6691a1a2265675b8caa33769d06b436d0d` |
| Artifact | `dist/clinemm-4.1.26-eoc02c01.vsix`, version `4.1.26`, **49655620 bytes** |
| Artifact SHA-256 | `61626fb9c24094ec6bf55fd63cc09136b8810ec8bd1a00bcf38cbe019af843b3` |
| Payload binding | packaged `extension/dist/extension.js` SHA-256 `be80549f…10fb3` == built bundle |
| Embedded source identity | **not supported** by the build (`esbuild.mjs` has no commit stamp) — not claimed |
| Installed/running identity | not verified — no install or run performed |

The packaged VSIX was built from the committed subject; the predecessor's dirty-build
`extension.js` (`85180558…`) was not reused. No push, no tag.

## F. Conservation

| Item | Status |
|---|---|
| Repository entry dirt | **authorized + consumed** — the predecessor repair, witness and 7 receipts were confirmed as intended incoming changes (`W0-AUTHORITY-RECON.md`) |
| Incident repo reconciliation | **OK** — `clinemm-third` and `clinemm-second` share lineage: incident HEAD `4f8faba0…` is an ancestor of both HEADs (20 commits behind) |
| Unrelated worktree | **untouched** — `.worktrees/act-pr-p0-01` @ `3bbe576d2` |
| Stashes | **none created, none consumed** |
| Predecessor evidence | **preserved** — no predecessor ACT document, evidence file or ledger projection modified |
| Ledger | **`PASSED`** |
| Remaining findings | **P1 / OC3** unchanged: a host wiring NEITHER ownership accessor (Hub/Remote omit both) still cannot distinguish unknown-owner from no-work. Out of scope here. |

## G. Gate-summary producer

`factory/scripts/gate-summary.ts` requires `FACTORY_RANGE_BASE_OID`; attempt 1 without it
exited 1 with `GATE_SUMMARY_RANGE_BASE_REQUIRED` and published nothing (the canonical
`.factory/gate-summary.json` stayed the unmodified Nov 25 document). Attempt 2 with
`FACTORY_RANGE_BASE_OID=b0a59c771…` (range = exactly this ACT's delta) ran for ~220 s
without publishing and was **terminated**; no summary was produced, so **no gate-summary
regeneration is claimed** and the canonical `.factory/gate-summary.json` remains the
previous document. The artifact identity in §E does not depend on that producer.

## H. Outstanding actions

1. **Live qualification** of BOTH repaired boundaries (`done` + discharge) per
   `W4-LIVE-CONTRACT.md`. Until then:
   `EXECUTION_OWNERSHIP_CONTINUITY_SOURCE_QUALIFIED_LIVE_PENDING`.
2. **OC3 follow-up (separate authority):** decide whether a host with no ownership
   authority should fail closed.
3. Nothing else. Historical causality remains `CONSISTENT_BUT_UNPROVEN`.

## Evidence artifact index

| Artifact | Purpose |
|---|---|
| `W0-AUTHORITY-RECON.md` | repository/branch/HEAD/worktree identity, entry-dirt authorization, incident-repo reconciliation |
| `W1-DEFERRED-LIFECYCLE-RECEIPT.md` | lifecycle witness + adversarial RED + bounded repair + post-repair GREEN |
| `W2-CONSERVATION-RECEIPT.md` | gate matrix, discriminated pre-existing baseline, commit identity, claim corrections |
| `W3-ARTIFACT-RECEIPT.md` | exact-head VSIX identity and content-binding provenance |
| `W4-LIVE-CONTRACT.md` | required live evidence, operator procedure, precise remaining live witness |
| `TERMINAL-REPORT.md` | this document |
