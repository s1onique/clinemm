# ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 — report

- PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
- REVIEWED_HEAD: `d8cf47bd738b17826f43fa42ed56440cef57597b`
- ENTRY_HEAD (discovered): `d8cf47bd738b17826f43fa42ed56440cef57597b` — identical to
  REVIEWED_HEAD; tracked tree clean at entry.
- AUTHORITY: native FWL
- TERMINAL DISPOSITION: `PASS_PRODUCTION_VERIFICATION_AUTHORITY_REPAIRED`
- REC-06 remains `pending` (this ACT does not accept it).

## W0 — Entry

`git rev-parse HEAD` = `d8cf47bd…` = REVIEWED_HEAD. `git status --short` clean at
entry. The fifth-dogfood evidence and every predecessor witness were preserved:
no file under `.factory/evidence/` from an earlier ACT was modified or removed,
and all predecessor acceptance evidence remains bound to REC-06 (verified with
`leamas ledger show EPIC-CLINEMM-IECR/REC-06`).

## W1 — P0: malformed observation authority (REPAIRED)

### Reproduced through the real `effectiveObservationRoots()`

| Resolver result | Reviewed-head behaviour | Repaired behaviour |
| --- | --- | --- |
| `"/tmp/roundc"` (string) | iterated CHARACTER BY CHARACTER → root set `["/tmp/ws-a","/","t","m","p","/",…]`; the injected `/` authorized the whole filesystem (`/etc/hostname` observable) | no authority (declared roots only) |
| `{ root: "/tmp/roundc" }` (object) | threw `{} is not iterable` OUTSIDE the existing `catch` | no authority, no throw |
| `["/tmp/roundc", null, 42]` (malformed array) | kept the valid-looking entries (partial authority) | no authority (all-or-nothing) |
| `["…/outsideName"]`, `["../outsideName"]`, `["."]` (relative) | accepted and resolved against the host cwd | refused (a root must be an ABSOLUTE location) |
| throwing resolver | no authority (already correct — preserved) | no authority |
| valid grant | verified (already correct — preserved) | verified |
| revoked / re-granted | honoured per observation (already correct — preserved) | preserved |

**Controlled artifact:** with the string grant the reviewed head observed a
controlled artifact outside the workspace (`pathWithinRoots` → true for the
whole filesystem); after the repair the same artifact is `inadmissible` /
`artifact_outside_observation_authority`.

### Repair

`apps/vscode/src/sdk/task-work-ledger/host-verification.ts`

- `validatedObservationGrant(value)` validates the resolver's COMPLETE return
  value: not an array → no authority; ANY unusable element → no authority
  (nothing is silently kept); usable roots must be non-empty AND absolute.
- `validatedDeclaredRoots(value)` does the same for the statically declared
  roots (a non-array authorizes nothing; non-absolute entries are dropped).
- The resolver call AND the use of its value are both inside the guard, so a
  non-iterable result can no longer throw out of the function.

No new permission subsystem; the existing containment, revocation and expiry
semantics are untouched.

### RED/GREEN evidence

`01-w1-red-against-reviewed-head.txt` — the same suite run against the
unmodified reviewed-head source: **5 failed / 4 passed** (the four passes are
exactly the preservation controls: throwing, valid, revoked, absent/empty).
`02-w1-green-after-repair.txt` — **9 passed**.

## W2 — P0: production evidence location (AUTHORIZED AND IMPLEMENTED)

Reconnaissance confirmed the ACT's premise: the ordinary VS Code path supplied
workspace authority only (`observationRoots` had no production caller), so the
sole admissible evidence location was the audited repository itself.

Smallest capability added — `apps/vscode/src/sdk/task-work-ledger/evidence-location.ts`:

```
<sessions dir>/<sessionId>.evidence
```

- HOST-created at the authoritative identity boundary
  (`attachTaskWorkLedgerForStartedSession`), bound to the authoritative session id;
- inside the EXISTING session-data directory (`resolveSessionDataDir()` / the
  `sessionsDir` the durable sidecar already uses) → existing containment and
  cleanup semantics apply; deleting the session deletes its evidence;
- a SEPARATE directory from `<sessionId>.work-ledger.json` /
  `.work-ledger.init.json` / `.work-ledger.lock`;
- outside the audited repository by construction; a configuration that would
  place it inside a workspace root is REFUSED
  (`evidence_location_inside_audited_repository`);
- revealed to the model through `inspect.evidenceLocations` (already wired via
  `coordinator.observationAuthority()`);
- stable across interruption/restore (path derived from session id + sessions
  dir, so a restore rediscovers it);
- cross-session isolated (one directory per session id; never the session-data
  directory, `/tmp`, `$HOME`, or a model-supplied path);
- wired as a LIVE grant (`roots: () => [path]`), so it rides the repaired
  validation seam and a removed directory authorizes nothing.

No new general-purpose permission manager. Arbitrary command-path grants are NOT
unioned into verifier authority.

## W3 — Connected production witness (PASS)

`task-work-ledger.verification-admissibility01-correction01.connected-witness.c24-c-bridge.test.ts`
(4 tests; bridge domain because the REAL `createShellTool` comes from `@cline/core`):

1. a fresh session creates its evidence location at the ordinary boundary;
2. the model-facing `inspect` exposes it (`evidenceLocations` contains it);
3. an EXTERNAL FUTURE artifact condition is ADMITTED;
4. the REAL engineering tool (`run_commands` over the SDK's own
   `createDefaultShellExecutor`) creates the artifact;
5. the REAL verifier observes it → the item becomes `verified`;
6. the semantic child is `attested` under the dogfood policy;
7. parent completion is HELD (`taskWorkLedgerCompletionHold` returns a hold);
8. runtime and durable sidecar agree (`durable.revision === committedRevision`,
   `durable.status === model.status`);
9. the audited repository is unchanged (`readdirSync(workspace)` is empty).

Controls in the same file:

- **ABLATION** — with the evidence grant refused (a location that would be inside
  the audited repository), the SAME external condition is refused
  (`inadmissible_verification_condition`), proving the production AUTHORITY (not
  the test) makes the witness possible.
- **CROSS-SESSION** — through the actual lifecycle: session B's authority does
  not contain session A's evidence location, and B's proposal citing A's
  artifact is refused while A classifies it as admissible.
- **RESTORE** — the binding is disposed (legitimate interruption) and re-attached:
  `restored === true`, the same evidence location is rediscovered, and the
  artifact is still admissible. No separate root collection is injected anywhere.

## W4 — Failed-verification ownership discriminator (NOT_REPRODUCED)

`…correction01.w6a-ownership.test.ts` (1 test, PASS).

Through the production seams (`attachTaskWorkLedgerForStartedSession`,
`binding.verifyItem`, `feedTaskWorkLedgerRuntimeRound`,
`renderActiveObjectiveInstruction`, `taskWorkLedgerCompletionHold`):

- an admissible machine-verifiable item is selected and ordinary rounds are charged;
- verification is requested while the predicate is legitimately unsatisfied; the
  UNSUCCESSFUL RECEIPT is consumed (`receipts` contains `unverified`; the item is
  never `verified`, never `withdrawn`);
- the runtime continues. Measured behaviour:
  - **dependency-blocked execution** is a DISTINCT fact — selecting the dependent
    item is refused with `unresolved_blockers`, and it does not cancel the
    prerequisite;
  - **bounded ownerless grace** is real and bounded: the quantum is released and
    ownership returns to the SAME unfinished item after the 3-turn scheduling
    grace (asserted `1 ≤ ownerlessTurns ≤ 3`);
  - **failed continuation** does not occur — an active-objective instruction for
    the re-established owner is delivered on the next turn;
  - **missing round charging** does not occur — rounds resume with the
    re-established owner. Rounds are deliberately NOT attributed to a fabricated
    item while the ledger is ownerless.
- completion remains held.

No scheduling change was made.

## W5 — Bounded feedback and admission controls (REPAIRED)

`…correction01.feedback.test.ts` (2 tests, PASS) drives ACTUAL TOOL RESULTS (real
`AgentRuntime` dispatch for the model-facing path):

| Fact | Distinguished by |
| --- | --- |
| missing artifact | `artifact missing: …` |
| missing required marker | `structure marker "NEEDLE" found 0/1 time(s)` |
| outside observation authority | refusal cause `artifact_outside_observation_authority` + the authorized `evidenceLocations` |
| ambiguous reference | refusal cause `artifact_ambiguous` |
| unreadable AUTHORIZED artifact | `artifact unreadable: …` and NOT `outside host observation authority` |
| unavailable observation authority | refusal cause `observation_authority_unavailable` + "the host has NO observation authority" |

**Gap found and repaired:** the host computed the verdict AND its cause in
`coordinator.verifyItem`, then discarded the cause — the model only saw
`disposition: committed` and could not tell the six facts apart.
`TaskWorkLedgerCoordinator` now retains the LAST host observation (bounded, one
entry, in-memory, non-durable — feedback, not authority) and
`ledger-tool.request_verification` reports it as `verification: { verdict, cause,
receiptId }` alongside the unchanged settlement.

**Initial root bypass — REPRODUCED and REPAIRED.** A session initialized with
`structure:<outside>:<markers>` committed a host-verification ROOT obligation
that could never be observed (initialization succeeded; the root stayed
`in_progress` with `unverified` receipts). `TaskWorkLedgerCoordinator.open` now
runs the ROOT condition through the SAME `findInadmissibleConditions` function
used for child items (no second admission rule). Production passes
`completionCondition: null` (`cline-session-factory.ts`), so the ordinary path is
unaffected.

**Committed ≠ verified** is preserved (four conditions committed, zero verified),
and a read-only `inspect` performs no classification for items without a
machine-checkable condition (measured ≤ 3 classifications for 3
machine-checkable items).

## W6 — Gates

| Gate | Result |
| --- | --- |
| TWL base suites (`src/sdk/__tests__/task-work-ledger*`) | 23 files / 226 tests PASS (`04-twl-base-suites.txt`) |
| Connected bridge witness | 4 tests PASS (`05-connected-witness-bridge.txt`) |
| Path-authority suites (`temporaryExternalPathAuthorities`, cross-instance) | 71 tests PASS (`08-path-authority.txt`) |
| Typecheck (`bunx tsc --noEmit`, apps/vscode) | exit 0 (`06-typecheck.txt`) |
| Touched-file lint (biome, apps/vscode config) | exit 0, 10 files (`07-lint.txt`) |
| FWL validation (`leamas ledger validate`) | `ledger validation PASSED` |

Executed: all of the above. Skipped (deliberately, per the ACT): the unrelated
full-suite sweep, VSIX packaging, installed-extension acceptance and live-model
acceptance.

## Files touched

- `apps/vscode/src/sdk/task-work-ledger/host-verification.ts` (W1 repair)
- `apps/vscode/src/sdk/task-work-ledger/evidence-location.ts` (W2 capability)
- `apps/vscode/src/sdk/task-work-ledger/session-host.ts` (W2 wiring + refusal log)
- `apps/vscode/src/sdk/task-work-ledger/coordinator.ts` (W5 root admission + observation retention)
- `apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts` (W5 model-facing feedback)
- `apps/vscode/src/sdk/__tests__/task-work-ledger.verification-admissibility01-correction01{,.evidence-location,.w6a-ownership,.feedback,.connected-witness.c24-c-bridge}.test.ts` (new witnesses)
- `apps/vscode/vitest.config.ts`, `apps/vscode/vitest.config.c2-4-c-bridge.ts`,
  `apps/vscode/tsconfig.json` (bridge-domain registration for the connected witness)
