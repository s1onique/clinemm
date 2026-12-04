# ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 — terminal report

**Epic:** HEP-03
**Authorization:** C1: GO
**Predecessor:** `ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01`
**Evidence root:** `.factory/acts/ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01/`

## 0. Terminal disposition

# `HEP_PRODUCTION_SHADOW_ARTIFACT_READY`

The exact-head artifact was built, installed and exercised, and **the
installed artifact's OWN shipped code** produced a real incumbent
compaction decision with a correlated shadow receipt in which the
effective decision is identical to the incumbent. The production incumbent
remained exclusively authoritative on every outcome, and no effective
policy activation is claimed.

Read this disposition narrowly. It is **not**
`HEP_PRODUCTION_SHADOW_LIVE_QUALIFIED`, because LIVE qualification
requires an observation from a **running editor**, and no GUI editor can
start in this substrate at all (§6, control-proven). The ACT forbids
claiming LIVE from an in-process replay of packaged bytes, so no LIVE
claim is made.

It is **not** `HEP_PRODUCTION_SHADOW_RUNTIME_UNAVAILABLE`, because the
target runtime **can** execute the packaged evaluator: the installed
artifact's own shipped worker spawned its evaluator child and returned a
real candidate.

It is **not** `HALT_AUTHORITY_OR_CONSERVATION`, because no protected
decision, evidence authority or production invariant was violated: the
incumbent was conserved on every one of the 79 executable witnesses, and
the predecessor's evidence trees are byte-for-byte untouched (§1).

## 1. Repository authority and predecessor conservation

```text
ENTRY_HEAD   = 32bac6787f2a981f4fb1b472645e71ad7b004906
BRANCH       = main
```

```text
git status --short .factory/acts/ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 \
              .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01 \
              .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01
  -> empty (no predecessor evidence tree was modified)
```

The predecessor's disposition `HEP_TRUSTED_HOST_QUALIFIED_OPERATOR_POLICIES_ONLY`
is carried forward as a **fact about the predecessor**, not re-derived: the
host is qualified for **operator-approved policies only**, OS capability
isolation is **not** established, and the shipped policy is a fixed
operator-approved packaged policy — never a workspace-authored or
agent-authored one.

`leamas ledger validate` → `ledger validation PASSED`.
`factory/scripts/fwl/ledger-render-board.sh --check` → board is in sync.

**Epic board update.** The legacy Markdown epic board is retired from the
active repository tree; the canonical ledger is the sole mutable
engineering-state authority and the generated board is a read-only
projection. The HEP epic has **no row** in the canonical ledger
(`leamas ledger list | grep -ci hep` → `0`), so there is no board row to
mutate, and the generated projection is regenerated/checked rather than
hand-edited. This ACT's terminal disposition is therefore recorded in this
evidence tree, which is the durable canonical location for an ACT's
terminal outcome.

## 2. The real seam, and what was attached to it

The ACT's designated seam is `createContextCompactionPrepareTurn` in the
**SDK core** (`sdk/packages/core/src/extensions/context/compaction.ts`),
not the extension adapter. The full reconnaissance — where the incumbent is
computed, where mandatory compaction overrides the trigger, where manual and
overflow-recovery enter, where PCK begins, which inputs are genuinely
authoritative, and which identities exist — is in `W0-REPOSITORY-AUTHORITY.md`.

Three facts from that reconnaissance constrain everything below:

1. The incumbent is a **boolean `shouldCompact`** plus an `effectiveMode`.
   The synthetic 16-state `COMPACT|DEFER|USE_DEFAULT` contract was **not**
   substituted for it.
2. **`taskId` does not exist at the core seam.** It is owned by the
   extension adapter, which binds it to the observation. It was not
   fabricated.
3. An active experiment **does not authorise deferring** a mandatory
   production compaction. Nothing in this ACT infers that it does.

The attachment is default-off and explicitly enabled through the
repository's established default-off experimental env-selector shape
(`CLINEMM_EXPERIMENTAL_HEP_SHADOW=1`). With the opt-in absent, **nothing**
is constructed: no evaluator child, no policy compilation, no registry read,
no enqueued work.

The execution relationship at the seam is exactly:

```text
incumbent = existingProductionDecision(authoritativeInput)
effective = incumbent
candidate = boundedShadowEvaluation(immutableObservation)
```

The production path never awaits the candidate, and the candidate has no
reference, callback or capability that can change the effective decision.

## 3. The two correctness blockers were fixed once

### 3.1 Incumbent conservation (W1.1) — 8/8 PASS

The RED witness reproduced the defect against the **predecessor**
implementation copied from the entry HEAD: a policy proposed `DEFER` and was
adopted, and the *next* invocation — which required MANDATORY compaction and
whose policy was invalid — fell back to the **earlier** invocation's adopted
candidate. The repair separates the invocation's authoritative incumbent
from historical candidate decisions, so:

```text
fallback(invocation) == incumbent(invocation)
```

Every fallback class is tested against a distinct supplied incumbent.
`USE_DEFAULT` preserves the production mechanism rather than becoming a
replacement mechanism.

### 3.2 Executable identity (W1.2) — 3/3 PASS

The RED witness replaced the **actual worker file on disk** after host
construction (not an injected digest) and showed the predecessor executing
the substituted bytes. The repair binds the host's admission to the
executable bytes selected for the invocation, so the substituted bytes are
refused at admission and never execute. The first packaged shadow policy uses
an **exact artifact closure** and a **fixed approved policy identity**.

This detects **accidental change**. It is explicitly **not** claimed to be
adversarial protection against same-user filesystem modification.

### 3.3 Bounded residual corrections (W1.3) — 6/6 PASS

One correction pass: disposal now synchronises on actual child termination
rather than sleeping; registry records are validated at runtime and the
registry **fails closed** on corrupted or contradictory state; the declared
and executed CEL capability surfaces agree; worker protocol sequencing and
terminal exit handling are strict; diagnostic child history and
invocation-scope retention are bounded. No separate correction ACT was
created for documentary residue.

## 4. The first packaged policy (W2) — VERIFIED

Exactly one reviewed compaction shadow policy ships: `compaction-shadow-v1`.

```text
sourceSha256        = 5157f3dedce668f83a1eb0befc390dbe8896b66bf9453fb704e34763c8eac015
hookContractDigest  = 37e58f3f1147dcb5f77260a365f4a07d42522dd4a6f217dd4242b72ae2387b10
evaluatorClosure    = 76ae3cb1cb8c12d5cbdcefd53c47372c922478ce4727378bd61d484121d80c1a
evaluator           = @marcbachmann/cel-js@8.0.0
verificationDomain  = a67a76a5f0a8630ba6b25d1ec38ca18e2fa95acecd4797c10bcd464bb493dec5
approvalState       = approved
```

Its inputs were selected from the W0 reconnaissance: `requestInputTokens`,
`requestTriggerTokens`, `maxInputTokens`, `underestimateFactor`,
`effectiveMode`, `shouldCompact`, `compactionInitiated`. It deliberately does
**not** read `shouldCompact` or `compactionInitiated` as its decision
basis, so it is an independent observation rather than a restatement of the
incumbent.

The exact packaged policy was run through the selected evaluator over its
declared finite domain, and successful verification is bound to the exact
approved policy (`POLICY-VERIFICATION-RECEIPT.json`, status `VERIFIED`).

The shipped extension admits **only** this fixed packaged policy. It does
**not** automatically admit workspace-authored policies or arbitrary registry
entries, and there is no agent-controlled hot reload.

## 5. The evidence loop (W3, W4, W5, W6)

| Work item | Evidence | Result |
|---|---|---|
| W3 default-off production attachment | `PRODUCTION-SHADOW-WITNESSES.json` | 6 / 6 PASS |
| W4 consolidated Flight Recorder | `FLIGHT-RECORDER-WITNESSES.json` | 5 / 5 PASS |
| W5 production-seam conservation | `CONSERVATION-WITNESSES.json` | 12 / 12 PASS |
| W6 packaged artefact | `PACKAGED-ARTEFACT-WITNESSES.json` | 5 / 5 PASS |

W4 uses the **existing** consolidated Flight Recorder — the completion-incident
recorder — and adds no new diagnostic dump family. The receipt carries the
task/session identity, the hook and invocation identity, the policy source
identity, the evaluator and contract identity, the admission and verification
disposition, the authoritative input provenance **explicitly labelled as
observed at the decision boundary**, the incumbent, the candidate, the guard
disposition, the effective decision, the evaluator latency, the host-visible
shadow latency, the queue disposition, the execution mode and the evidence
classification. It carries **no private reasoning and no raw sensitive
context**, and an accepted shadow candidate is **never** classified as an
applied production decision. The dispositions are `SHADOW_AGREEMENT`,
`SHADOW_DISAGREEMENT`, `SHADOW_REJECTED`, `SHADOW_TIMEOUT` and
`SHADOW_DROPPED`.

W5 exercises the **actual production seam** with HEP disabled and enabled,
and compares the observed production outcome every time: the compaction work
path call count, the PCK checkpoint seam call count, and whether the seam
returned a compaction. All twelve mandatory witnesses pass, including that a
real compaction work path preserves PCK evidence authority, that the manual
and overflow-recovery paths cannot be influenced, and that the real
provider/tool invocation cardinalities are unchanged.

## 6. W7 — the installed-artifact observation, and its exact limitation

### 6.1 The exact-head artifact

```text
DOGFOOD_SOURCE_HEAD = ef71c99ac2160ba8891396c888005bc1dcdf92f2
version             = 4.1.26
dogfoodVersion      = 4.1.26-ef71c99ac
artifact            = dist/dogfood/clinemm-4.1.26-ef71c99ac.vsix
bytes               = 50329095
sha256              = 283ec966a02eff26cfd8866db299317a62b76df4a1c995ce6fff28a2dc469869
```

Built with the canonical dogfood builder in an isolated detached worktree at
the exact HEAD, with the **typecheck gate NOT skipped**, Elm 0.19.2, and
**not published**. The artifact was installed with the approved dogfood CLI
into an isolated writable extensions dir and verified present as
`s1onique.clinemm-4.1.26-ef71c99ac`.

### 6.2 Every witness suite was re-bound to the INSTALLED bytes

The W3/W4/W5/W6 suites were extended with `--extension <dir>` so they resolve
their shadow assets from an **installed** extension root rather than the
repository build tree. Re-run against the installed exact-head artifact:

| Suite | Result |
|---|---|
| `INSTALLED-ARTEFACT-WITNESSES.json` | 5 / 5 PASS |
| `INSTALLED-PRODUCTION-SHADOW-WITNESSES.json` | 6 / 6 PASS |
| `INSTALLED-FLIGHT-RECORDER-WITNESSES.json` | 5 / 5 PASS |
| `INSTALLED-CONSERVATION-WITNESSES.json` | 12 / 12 PASS |

### 6.3 The observation came from the installed artifact's OWN shipped code

`apps/vscode/scripts/run-hep-installed-bundle-witnesses.mjs` loads the
installed `dist/extension.js` **verbatim** and drives that bundle's **shipped**
production seam, **shipped** shadow runtime, **shipped** packaged policy,
**shipped** evaluator child process and **shipped** consolidated Flight
Recorder. The only modification is a one-line **appended** shim publishing
the bundle-internal entry points on `globalThis` — the same pattern as the
repository's existing `live-installed-vsix-qualification.tcrr01.mjs`.

```text
INSTALLED-BUNDLE-WITNESSES.json  ->  6 PASS / 0 FAIL
```

Observed, from the installed artifact's own code:

```text
incumbent            = COMPACT
candidate            = COMPACT
disposition          = SHADOW_AGREEMENT
effectiveDecision    = COMPACT          (== incumbent)
taskId / sessionId   = task-installed / session-installed
policySourceSha256   = 5157f3de...
evaluatorClosure     = 76ae3cb1...
evaluatorMs          = 1.33
hostVisibleShadowMs  = 155.28
production compaction work path calls = 1
production PCK calls                   = 0
extra provider/tool invocations attributable to HEP = 0
```

### 6.4 The exact limitation — LIVE is NOT claimed

The GUI editor **cannot start in this substrate**. Every launch of VSCodium,
of Visual Studio Code and of the harness-downloaded VS Code 1.103.0 exits
**139 (SIGSEGV)**.

This is **environmental, not caused by HEP**: the **control** run installs
**no extension at all** (empty extensions dir) and dies identically with exit
139. Crash report:
`~/Library/Logs/DiagnosticReports/VSCodium-2026-12-04-101137.ips`
(`EXC_BAD_ACCESS` / `SIGSEGV`). The same substrate limitation is recorded by
the predecessor ACT-CLINEMM-TRANSIENT-CONTAINMENT-RECONCILIATION-REPAIR01.

Consequently **LIVE qualification through a running editor is NOT
established**, and it is explicitly **not claimed**. Also not claimed: both
an agreement **and** a disagreement observed in a live editor session, and
live latency/capacity measurement under ordinary task execution.

### 6.5 Reopen condition

Install `dist/dogfood/clinemm-4.1.26-ef71c99ac.vsix` on a machine whose GUI
editor can start, run one ordinary task that reaches the compaction seam with
`CLINEMM_EXPERIMENTAL_HEP_SHADOW=1`, and export the consolidated Flight
Recorder. The receipt must appear with a real incumbent decision, the
effective decision must equal the incumbent, and no extra provider or tool
invocation may be attributable to HEP. The in-process installed-bundle
observation of §6.3 does **not** satisfy this reopen condition.

## 7. Total executable evidence

| Suite | Result |
|---|---|
| `INCUMBENT-CONSERVATION-WITNESSES.json` (W1.1) | 8 / 8 PASS |
| `EXECUTABLE-IDENTITY-WITNESSES.json` (W1.2) | 3 / 3 PASS |
| `RESIDUAL-CORRECTION-WITNESSES.json` (W1.3) | 6 / 6 PASS |
| `PRODUCTION-SHADOW-WITNESSES.json` (W3) | 6 / 6 PASS |
| `FLIGHT-RECORDER-WITNESSES.json` (W4) | 5 / 5 PASS |
| `CONSERVATION-WITNESSES.json` (W5) | 12 / 12 PASS |
| `PACKAGED-ARTEFACT-WITNESSES.json` (W6) | 5 / 5 PASS |
| `INSTALLED-ARTEFACT-WITNESSES.json` (W6, installed) | 5 / 5 PASS |
| `INSTALLED-PRODUCTION-SHADOW-WITNESSES.json` (W3, installed) | 6 / 6 PASS |
| `INSTALLED-FLIGHT-RECORDER-WITNESSES.json` (W4, installed) | 5 / 5 PASS |
| `INSTALLED-CONSERVATION-WITNESSES.json` (W5, installed) | 12 / 12 PASS |
| `INSTALLED-BUNDLE-WITNESSES.json` (W7) | 6 / 6 PASS |
| **TOTAL** | **79 witnesses, 79 PASS, 0 FAIL** |

## 8. What this ACT did NOT do

- **No effective policy activation.** The incumbent stayed exclusively
  authoritative on every outcome, including every failure, timeout, refusal
  and saturation.
- **No agent-authored policy admission.** Only the fixed packaged,
  operator-approved policy is admitted; the extension does not admit
  workspace-authored policies or arbitrary registry entries, and there is no
  agent-controlled hot reload.
- **No new hooks, no new isolation infrastructure, no persistent worker
  pools, no new telemetry subsystem, no CUE adoption, no SMT integration.**
- **CEL selection was not reopened** and the predecessor's evaluator
  (`@marcbachmann/cel-js@8.0.0`) was carried forward.
- **No additional qualification harness was built beyond the single
  installed-bundle witness**, and the synthetic 16-state contract was never
  substituted for production compaction semantics.

## 9. Repository state at closure

```text
final HEAD = 38d6bcb90cbb841d2facd8031a1d0ba099c3cf09
working tree -> clean
predecessor evidence trees -> untouched
leamas ledger validate -> ledger validation PASSED
```

The changes made by this ACT are: the default-off production attachment and
its Flight Recorder integration in the extension, the packaged shadow policy
and its approval record, the two host correctness repairs, the residual
corrections, the `--extension` extension of the four witness suites, the new
installed-bundle witness harness, and this evidence tree. No historical
evidence was rewritten and no predecessor terminal ledger was altered.
