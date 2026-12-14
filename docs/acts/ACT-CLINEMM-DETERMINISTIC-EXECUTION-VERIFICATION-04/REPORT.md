# DEV-04 — Normal-session provisioning and integrated verification authority

`ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04`, epic
`EPIC-CLINEMM-VERIFIED-EXECUTION-01`, predecessor `DEV-03-C1`.

## Terminal disposition

**`VERIFIED_EXECUTION_ADMISSION_AUTHORITY_BLOCKED`**

The normal-session product path is now SOURCE-QUALIFIED: a real session
provisioned through the production attach seam carries one host-authorized
executable obligation, executes it through the incumbent manager, and settles it
only on a genuine executed PASS. The **admission-authority invariants carried
forward from DEV-03-C1 are NOT complete** (F1 stale-prerequisite admission with an
active dependent, F2 authority-loss discrimination). Those remain activation
gates; this ACT does not claim them.

## Delivered source identity

| Fact | Value |
| --- | --- |
| HEAD before this ACT | `8503326747957699bbf708e06b06babe79979f45` |
| Delivered source commit | `c2f94724f0e8de1623c36102ad11130204cd30bb` |
| Production files changed | 2 (`session-host.ts` +28 lines; new `product-verification-provisioning.ts`) |
| Test files added | 1 |
| Reconnaissance artifact | `docs/acts/...-04/W0-PROVISIONING-SEAM.md` |
| Tracked tree at delivery | clean for the delivered paths; this report is committed separately |
| Protected stashes | `stash@{0}: SEP01-baseline-vscode` preserved, untouched |

## W0 — the seam that was actually missing

The single decisive W0 finding (see `W0-PROVISIONING-SEAM.md`):

> `TWLExecutableVerificationAuthority` was threaded through
> `TWLSessionBindingOptions` → `openTaskWorkLedgerForSession` →
> `TaskWorkLedgerCoordinator`, but **no production module ever constructed one**.

`attachTaskWorkLedgerForStartedSession` supplied `completionPolicy`,
`rootAssurance`, `observationRoots` and `qualificationRequirement` to
`openTaskWorkLedgerBinding`, and never `executableVerification`. Every normal
session therefore ran with no authorized executable route: an
`executable_verification` obligation failed closed for ever and the capability
was unreachable from the product.

## W1/W2 — the delivered composition

`apps/vscode/src/sdk/task-work-ledger/product-verification-provisioning.ts`
composes the incumbent authority from facts the host **already held** at the
identity boundary:

| Authority input | Source (pre-existing) |
| --- | --- |
| `manager` | `input.qualificationExecutor` — the same `CommandJobManager` `run_commands` uses |
| `workspaceRoot` | `input.workspaceRoots[0]` — the root the host already admitted |
| `checkFor` answer | `input.localQualificationContract.check` — a `declareAuthorizedLocalCheck` capability object |

`session-host.ts` passes it into the **same** `openTaskWorkLedgerBinding` call,
so there is one session identity, one committed ledger, one settlement authority
and one registered binding. No second coordinator, no new registry, no new
execution facility, and no model-reachable channel to any of the three inputs.

Initial supported profile (W2): the bounded **host-authorized local engineering
check** over a committed local Git subject, producing `executed_check` evidence.
No oracle pinning is claimed by the delivered witness (F6 stays restricted).

`checkFor(itemId)` fails closed per obligation: no committed model, no
`executable_qualification_required` task requirement, no such item, or an item
whose assurance is not `executable_verification` all answer `null`, which the
coordinator turns into a refusal **before** opening a verification request.


## W3 — what was actually executed

`apps/vscode/src/sdk/__tests__/task-work-ledger.normal-session-provisioning.dev04.w1w3.test.ts`
drives the **real production seam** — `attachTaskWorkLedgerForStartedSession`
(the same function `VscodeSessionHost.create` calls), the real registry
(`getTaskWorkLedgerBinding`), the real compiled Elm kernel, the real
`buildTaskWorkLedgerTool` model surface, the incumbent `CommandJobManager`, real
child processes and a real git working copy. Only the temporary filesystem root
and the session-data directory are substituted.

**5/5 PASS** (`command-job:cmd_mxn0jrw9s5afcxdq`):

| Arm | Observation |
| --- | --- |
| `PROVISIONED` | Registry entry **is** the binding the production attach returned; the host-committed executable obligation settles with `state=verified`, `source=executed_check`, `receiptId=executable-evidence:*`; the dependent becomes selectable |
| `FAIL THEN REPAIR` | Genuine executed FAIL records `unverified` / `executed_check` and settles nothing; the dependent is `refused`; a committed implementation-only repair under a byte-identical oracle then PASSes and the dependent is released |
| `CONSERVED` | No host-authorized check ⇒ no authority ⇒ no executed settlement, **even though the workspace would pass** |
| `REFUSED` | `propose_breakdown` with `assuranceRequirement=executable_verification` is refused by the model surface and commits nothing |
| `PROVISIONING DISCRIMINATOR` | Every missing premise ⇒ `undefined`; a look-alike check object carries no capability; only a committed executable obligation under a task requiring executable qualification receives the check |

## W5 — model affordance

No new surface was added. The existing projection and tool feedback already
distinguish the states the model needs, and the product path now makes two of
them **reachable for an ordinary session** for the first time:

- an executable obligation that fails closed **before** a request is opened
  (`executable_verification_unavailable:<item>`, `executable_check_not_authorized:<item>`);
- a genuine executed FAIL recorded truthfully (`unverified` / `executed_check`)
  so the repair route stays lawful.

Adding a new model-facing rendering was deliberately **not** done: W5 permits
existing projections, and the only missing fact was that no session could reach
the capability at all.

## W6 — acceptance matrix (honest status)

| AC | Status | Basis |
| --- | --- | --- |
| AC-01 normal attach provisions an authorized executable obligation | **PASS** | witness `PROVISIONED` |
| AC-02 registered binding is the one verification uses | **PASS** | `expect(getTaskWorkLedgerBinding(sessionId)).toBe(lastAttached)` |
| AC-03 ordinary task without provisioning is unchanged | **PASS** | witness `CONSERVED` |
| AC-04 unauthorized model-created executable authority refused | **PASS** | witness `REFUSED` |
| AC-05 genuine FAIL cannot settle | **PASS** | witness `FAIL THEN REPAIR` |
| AC-06 semantic/artifact settlement cannot bypass executable assurance | **CONSERVED** | predecessor roster `DEV-02 W4 AC-15 SELF_ATTESTATION` |
| AC-07 unchanged authorized oracle passes after repair | **PASS** | witness `FAIL THEN REPAIR` |
| AC-08 new genuine receipt settles | **PASS** | witness `PROVISIONED` |
| AC-09 current prerequisite permits an ACTIVE dependent | **NOT ESTABLISHED** | F1 — no arm retains an active dependent at the admission boundary |
| AC-10 stale prerequisite denies the dependent | **PARTIAL** | the witness denies after FAIL; the stale-prerequisite arm remains the ownerless DEV-03-C1 refusal |
| AC-11 scoped repair remains possible | **PASS (bounded)** | committed implementation-only repair; the model-facing repair affordance was not re-driven |
| AC-12 requalification restores progression | **PASS** | witness `FAIL THEN REPAIR` |
| AC-13 failed revocation cannot authorize progression or completion | **PARTIAL** | predecessor roster `DEV-03 W5 AC-04/AC-05`; not re-executed on the product path |
| AC-14 missing authority fails closed on an unchanged subject | **PASS** | `CONSERVED` + discriminator |
| AC-15 missing/foreign receipt identity refused | **NOT ESTABLISHED** | F3 — still a nonemptiness check |
| AC-16 separate-process restoration grants no credit | **NOT EXECUTED** | F4 |
| AC-17 unauthorized oracle substitution rejected | **PASS** | discriminator (look-alike check) |
| AC-18 disabled profile conserves incumbent behaviour | **PASS** | witness `CONSERVED` |
| AC-19 task-level executable qualification conserved | **CONSERVED** | predecessor roster (66/66) |
| AC-20 final completion requires applicable mandatory evidence | **NOT RE-EXECUTED** | F5 — the DEV-03-C1 completion pair remains the evidence |


## Required delivery gates

| Gate | Result |
| --- | --- |
| DEV-04 integrated witness | **5/5 PASS** |
| Predecessor conservation roster (DEV-02 / DEV-02-C1 / DEV-02-C1-A1 / DEV-03 / DEV-03-C1) | **14 files, 66/66 PASS** (includes the 5 DEV-04 tests) |
| DEV-03-C1 W2 admission witness re-run with the new composition present | **3/3 PASS** |
| Biome (changed production files) | **clean** |
| Canonical typecheck (`tsc -p apps/vscode --noEmit`) | **166 errors — unchanged external TS6059 set**, with **no** error naming `product-verification-provisioning.ts` or `session-host.ts` |
| Canonical SDK build | **not run** (no SDK package was touched; the change is extension-side) |
| Elm tests | **not run** — the kernel was not modified (0 new kernels, 0 new transitions) |
| Dogfood feature conservation (`check-dogfood-feature-conservation.ts`) | **OK** — 9 runtime capability switches inventoried, every one enabled or explicitly excluded. No new switch was added: the seam is gated by the existing `twl-local-qualification-selection` / `twl-local-qualification-dogfood-default` profile entries |

`F8` remains an **external gate**: the canonical typecheck is red on the same 166
pre-existing `TS6059` errors. Establishing that DEV-04 did not edit the offending
file is **not** a green canonical gate, and this report does not claim one.

## Residual findings — status after DEV-04

| ID | Severity | Status after this ACT |
| --- | --- | --- |
| F1 | P0 for activation | **OPEN.** Ordinary-work admission with an ACTIVE dependent and a stale prerequisite is still unqualified. The DEV-03-C1 stale arm refuses an OWNERLESS session, which is not the counterfactual. |
| F2 | P0 for activation | **OPEN.** A missing coordinator authority can still preserve applicability through the process-local settlement record. Not changed here: the DEV-03-C1 record carries no "authority-bound" discriminator. |
| F3 | P1 | **OPEN.** `receiptId` is still checked for nonemptiness, not membership in the committed obligation's actual receipts. |
| F4 | P1 | **OPEN.** No separate-process restoration witness was executed. |
| F5 | P1 | **UNCHANGED.** Task-level qualification evidence in the completion pair is still a constructed host observation; the integrated product path was not used. Evidence claim stays limited. |
| F6 | P1 | **BOUNDED, as prescribed.** The delivered profile is the local engineering check with no oracle pinning; no stronger assurance is advertised. |
| F7 | P1 | **OPEN.** Malformed applicability decoding remains permissive. |
| F8 | External gate | **RED, external.** 166 `TS6059` errors, unchanged. |
| F9 | P2 | Non-blocking. |

## Explicit exclusions respected

No new verification kernel, no predicate DSL, no dependency graph, no persistent
evidence database, no hermetic build system, no verification cache, no
dirty-worktree support, no APPVERIF redesign, no Leamas integration, no broad Elm
migration. The kernel was not touched at all.

**No VSIX packaging, no extension installation and no GUI launch were performed.**

## Operator dogfood recipe (handoff, not executed here)

This ACT did **not** run a live autonomous session (that is DEV-05). The recipe
the operator can run to observe the new capability is:

1. Launch the extension in the dogfood profile in a repository whose workspace
   declares the host-owned local check catalog entry (the incumbent
   `repository-hygiene` selector), so `resolveLocalQualificationActivation`
   returns a `contract` for the session.
2. Start an ACT-mode task with a non-empty objective. The attach seam composes
   the executable authority from the executor, the workspace root and that
   check — no environment variable of its own is required.
3. Ask the model to propose an engineering obligation that demands executed
   evidence and to commit it. The obligation must land under the task's
   committed `executable_qualification_required`.
4. Ask the model to request verification. Expect: a real child process, an
   `executed_check` receipt, and a `verified` obligation on PASS — or a truthful
   `unverified` on FAIL with the repair route still open.
5. To observe the **fail-closed** boundary instead, disable the local
   qualification selection (`CLINEMM_TWL_LOCAL_QUALIFICATION_SELECTION=0`): the
   same request must be refused with no settlement, even on a passing workspace.

## Limitations of this qualification

- The integrated witness is a REAL_PRODUCTION_SEAM witness, not a live
  autonomous session.
- The witness commits its obligation through the host-side coordinator
  (`proposeBreakdown`), because `attachTaskWorkLedgerForStartedSession` accepts no
  `items` and the model surface is (correctly) forbidden to declare
  `executable_verification`. A production caller that commits executable
  obligations host-side at task admission is therefore still required before an
  autonomous model can encounter one without host help.
- The admission counterfactual (F1) and authority-loss discrimination (F2) were
  **not** established and are the activation prerequisites this disposition
  names.
