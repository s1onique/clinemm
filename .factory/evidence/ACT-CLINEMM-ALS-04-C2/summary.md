# ACT-CLINEMM-ALS-04-C2 — Production Read Authority Integration and Semantic Provider Qualification

Bounded corrective integration/qualification of the ALS-04 `code_intelligence`
tool. No VSIX, no operator GUI dogfood, no live enablement, no ALS-05.

## 1. Identity (W0)

| Field | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| Tracked status at entry | clean |
| Protected stashes | NONE |
| ENTRY_HEAD | `ae0d01ab539385e1326cd3ea7362ea3768e592aa` |
| ENTRY_TREE | `5e2a3d338c2452e696ddcc59ba8c7025acc65b85` |
| SUBJECT_HEAD | `b090afbd2f4f3eefafc19b679e1fa7d28ea5793c` |
| SUBJECT_TREE | `92f064a28065645429be82d9f4b9cc5fd581d9b4` |
| Parent C1 subject | `7f99ed0810df03f1cb759e5201acef995ae9f8b4` |
| Parent C1 final | `ae0d01ab539385e1326cd3ea7362ea3768e592aa` |

Parent C1 reconciliation: the reported C1 subject/final are PRESENT in linear
history; `code-intelligence-tool.ts` blob is byte-identical at C1 subject and
C1 final (`05c27377f23c9860…`). No history rewrite, no C1/D2 bytes overwritten.

## 2. Seam map (W0)

Real session construction: `vscode-session-host.ts` `create()`/`startSession()`
→ `createVscodeExtraTools` (`vscode-runtime-builder.ts`) → tool
policy/registration → `code-intelligence-vscode-host.ts` → `code-intelligence-tool.ts`.

- **F08 root cause:** the `createVscodeExtraTools` call in
  `vscode-session-host.ts` omitted `codeIntelligenceReadAuthority`, so the tool's
  `resolveReadAuthority` was `undefined` in production → fail-closed
  `read_authority_unavailable`; an admitted session could not actually work.
- Incumbent read policy: `ClineIgnoreController.validateAccess` (cwd-bound
  `.clineignore`), the same authority ordinary session reads consult.

## 3. Repairs delivered (W1)

- **NEW `code-intelligence-session-authority.ts`:**
  `createSessionCodeIntelligenceReadAuthority(cwd)` — owns a real
  `ClineIgnoreController` lifecycle (`initialize`/`isReady`/`dispose`) and
  `resolveReadAuthority(absolutePath)`; fail-closed to `"unavailable"` when
  uninitialized, disposed, root-mismatched or throwing; returns `true`/`false`
  from `validateAccess` otherwise. Never an always-allow predicate.
- **`vscode-session-host.ts`:** builds the authority ONLY when
  `resolveCodeIntelligenceEnabled()` is true (explicit opt-in), keeps it in a
  private `codeIntelligenceAuthority` holder, passes a late-binding
  `codeIntelligenceReadAuthority` to `createVscodeExtraTools`, disposes any
  previous authority on replacement, and revokes it in `dispose()`.
- **`code-intelligence-tool.ts` (F09/F10/F11):** acquires the host-wide single
  admission lane and starts the whole-request deadline at ENTRY with a sticky
  `expired` flag; new `runAdmittedLifecycle` sequences async
  `classifyPath`/`authorizeRead`/`resolveSourceDocument` with sticky re-checks
  after each await; `checkContinuity(…, isExpired)` includes sticky expiry;
  `runAdmittedRequest` re-authorizes the source read before publication,
  re-authorizes disclosed targets via `reauthorizeDisclosedTargets` (drops
  newly-denied, truthful `all_results_filtered_out`), and runs a synchronous
  `peekSourceDocument` freshness gate (`stale`/`source_document_changed`).
- **`code-intelligence-vscode-host.ts`:** adds `toSnapshot()` helper and a
  synchronous `peekSourceDocument`.

No existing authority, command, completion, resource-allocation or tool policy
was modified. Both profiles remain default OFF; explicit opt-in only.

## 4. Witness matrix (W2)

NEW `apps/vscode/src/sdk/code-intelligence-boundary-c2.test.ts` (7 witnesses):

| Witness (named `it`) | Gate | Assertion |
| --- | --- | --- |
| positive admission through the REAL session authority controller | Q02 | admitted file succeeds through real session authority → registration → tool → adapter (only editor transport doubled) |
| an IGNORED source is refused by the real controller with no open or dispatch | Q02/Q03 | ignored source refused; zero open, zero dispatch, zero sentinel |
| uninitialized / disposed / mismatched-root authority fails closed with zero dispatch | Q02 | unavailable/mismatched authority refuses; no permissive fallback |
| filters an early-accepted target invalidated before publication | Q03/Q06 | early-accepted target denied before publication is absent; no leak |
| F09: withdraws source read permission while result processing is pending and publishes no payload | Q03 | withdraw during pending result → `unauthorized`/`source_read_denied`, `locations` undefined |
| F10: deadline during async pre-admission refuses and a later resolution cannot dispatch | Q05 | deadline during `classifyPath` → `deadline_or_occupied`/`provider_deadline`; `dispatched === 0` after late resolution |
| F11: the synchronous publication gate refuses a document stale only via peekSourceDocument | Q04/Q06 | sync freshness gate detects version change → `stale`/`source_document_changed`, `locations` undefined |

Existing suites conserved (unchanged): 22 baseline tool tests, 6 registration
tests, 17 C1 boundary witnesses — all still GREEN.

- **Q01** both defaults OFF / explicit opt-in only — conserved (registration).
- **Q02** session composition + denied/uninitialized fail-closed — 3 F08 witnesses.
- **Q03** source withdrawal before/while pending + target re-authorization — 2 witnesses.
- **Q04** publication freshness — F11 sync gate witness.
- **Q05** whole-request deadline + sticky expiry + late exclusion — F10 witness.
- **Q07 / S08** actual built-in TS/JS provider — **NOT_EXECUTED** (see §6).
- **Q08** baseline+C2 suites, typecheck, hygiene, dogfood, ledger — all GREEN (§5).

## 5. Executed commands and exit codes

| Command (cwd) | Result | Receipt |
| --- | --- | --- |
| `cd apps/vscode && ~/.bun/bin/bun x vitest run src/sdk/code-intelligence-tool.test.ts src/sdk/code-intelligence-registration.test.ts src/sdk/code-intelligence-boundary-c1.test.ts src/sdk/code-intelligence-boundary-c2.test.ts` | exit 0 — **52 passed / 52** (22+6+17+7) | `raw/vitest-c2.log` |
| `cd apps/vscode && ~/.bun/bin/bun x tsc --noEmit` | exit 0 | `raw/extension-typecheck.log` |
| `~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts` | exit 0, 19323 tracked paths, 0 ephemeral root fixtures | `raw/repository-hygiene.log` |
| `~/.bun/bin/bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | exit 0, 9 switches inventoried/justified | `raw/dogfood-feature-conservation.log` |
| `leamas ledger validate` | `ledger validation PASSED` (exit 0) | `raw/ledger-validate.log` |
| `git diff --stat ae0d01ab5 HEAD -- apps/vscode/src` | 5 files, +844 / -71 | `raw/protected-delta.txt` |
| `git stash list` | empty (no protected stashes) | `raw/protected-stashes.txt` |

`bun` is `~/.bun/bin/bun` (not on PATH).

## 6. Scope limitations (honest classification)

- Evidence class: **REAL_PRODUCTION_SEAM** for session read authority
  (real `ClineIgnoreController`), registration, tool, adapter, containment and
  lane/deadline; **SYNTHETIC_REAL** for provider payload and editor transport.
- **S08 / Q07 NOT_EXECUTED:** the actual built-in TS/JS language provider was not
  exercised through an isolated extension development host in this session.
  No fake provider, canned payload, synthetic location or transport stub was
  substituted. Reproducible operator handoff: isolated extension dev host,
  disposable trusted workspace, built-in TS/JS support active, restricted
  `CLINEMM_CODE_INTELLIGENCE` opt-in, real production session with incumbent
  read authority; assert workspace-relative definition/references/inert hover,
  plus denied-source/denied-target controls. Disposition is therefore **C2-D2**.
- **Hover confidentiality disposition:** conservative posture preserved from C1 —
  hover text is opaque provider prose admitted only when the SOURCE is admitted,
  bounded (400/32/2048) and labelled untrusted; string sanitization is NOT
  claimed to prove provenance of imported/denied dependency content. Hover on a
  denied source is refused. Because hover is not independently proven to
  disclose only authorized provenance, all-three-operations qualification is not
  claimed.
- **RED receipts:** C2 witnesses are GREEN. Mutation-based RED receipts for C2
  were NOT captured in this session; the F08 root cause was established from
  source inspection (the omitted `codeIntelligenceReadAuthority` argument), not
  from a pre-fix RED run. Recorded honestly (P2, nonblocking).
- Deadline response is distinct from provider termination: the editor provider
  exposes no abort; the lane stays occupied until admitted work settles.

## 7. Not authorized / not done

No VSIX packaging, no operator GUI dogfood, no live enablement, no push, no
ALS-05 work, no automatic normal-profile promotion, no parent D2 rewrite.

