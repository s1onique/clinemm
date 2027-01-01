# ACT-CLINEMM-OPD-02-C5-INTEGRATED-ADMISSION-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01

**BOUNDED C5 DISPOSITION: `D2 OPD02_C5_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`.**
Root item **NOT** attested. This ACT is a **honest partial**: the reproduced QD1
discriminator was executed and closed to a documented root cause, and an additive
versioned successor fixture was authored, executed and committed. W1b (QD2/QD3),
W2 (formal/mutation/replay), W3a (integrated A02 native PASS) and W3b (typed
composed independently-accepted CQ CURRENT) were **NOT EXECUTED**.

---

## 0. Authorized checkout, custody and toolchain (W0 — COMPLETE)

| Fact | Observed value |
| --- | --- |
| ENTRY_HEAD | `badec3cfa40f17407754b41a81332db50df1d2ee` |
| ENTRY_HEAD^{tree} | `0bd64100b3370b7e97d07e755b9e75d8a3dd13d0` |
| branch | `main` |
| local `origin/main` | `badec3cfa40f17407754b41a81332db50df1d2ee` (equal to HEAD) |
| porcelain (`git status --short`) | empty — no tracked/staged/untracked dirt |
| stashes | `stash@{0}: On main: SEP01-baseline-vscode` — **preserved, untouched** |
| worktrees | 4 pre-existing prunable foreign worktrees under `/private/tmp/...` — **untouched** |
| C4 manifest | **33/33 OK** from repository root |
| C4 manifest digest | `e669fcf441c440facd79bafce62ff3b892fd148b8b48d6ee0cc907719cb72d9b` — **exact match** to the frozen preparation value |
| C1 seal | **87/87 OK** (ACT-directory-relative manifest digest `9b7bad579f612dbb1280ffacb705e1120d022f7f6800ada9f6e9fa37d0251627`) |
| `.opd02c4-scratch/` | absent from filesystem, absent from porcelain and from the ignored listing — no C4 scratch residue to classify |
| C5 evidence dir | did not exist at entry |

### Frozen anchor digests re-observed (all 11 identical to the ACT frozen table)

| Repository-relative path | SHA-256 |
| --- | --- |
| `sdk/packages/shared/src/runtime/model-behavior-trace.ts` (C3 repair) | `0c54be50b65863c31aca4ad38b7ee57169d92a0697109237148329d0014991d4` |
| `apps/vscode/src/sdk/context-accounting-report.ts` | `1b8ad2cb7406d8080e1b99c5f34257b8639ca014fa86e61675da5a097143ec02` |
| `tools/formal-verification/verification/opd02.pause-authority.dfy` | `7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d` |
| `apps/vscode/elm/pause-authority/vendor/pause-authority.js` | `1bbaef3968746c731a5a6c5c5cb71ea207949d705696b6c194e0e95adc2d0fd1` |
| `tools/formal-verification/verification/opd02c4.transport.dfy` | `1f5a0cfdd83cc76563dbe4d2a0ea5e683c3559a88b7a5e0284ff252ec1059e3a` |
| `tools/formal-verification/verification/opd02c4.compiled-correspondence.ts` | `fc256afcd8bc0d1e92cebfe30ee94bac97ff3e8a14ca23735cc4eac3a325450a` |
| `tools/formal-verification/verification/opd02c4.compiled-correspondence.controls.ts` | `8d5ed5e9cd552949eecc54081b2f1a8dfdd56c507940ccc96cf923e9f61315b0` |
| `tools/formal-verification/verification/opd02c4.strict-correspondence.ts` | `e47db1f62389b0d57efbc76ae9947a92b848ed7f5203112b87983c435398fc49` |
| `apps/vscode/src/sdk/__tests__/opd02c4.executable-correspondence.witness.test.ts` | `629513ec137e44ebca1af2e02b943080d12238d481196e2ae76f02c2704d051a` |
| `tools/formal-verification/verification/ctx01c1.correspondence.ts` | `549e3bbaca248dafe60a3b2197c10cd09aa6cd5f257f302faa5615bfa0c6515b` |
| `tools/formal-verification/verification/ctx01c2.correspondence.ts` | `231b7e5e31aea41378d70012ab6605b90c976bbc1bf71c85f4da37093cfdad8a` |

`ctx01c1.correspondence.ts` was **not edited** (digest unchanged). No C1/C2/C3/C4
source, evidence, model or control byte was modified or retro-sealed.

### Pinned toolchain (re-observed under `nix develop path:./tools/formal-verification`)

The default nix fetcher cache `~/.cache/nix/fetcher-cache-v4.sqlite` is
**read-only**; a writable `XDG_CACHE_HOME=/tmp/opd02c5-scratch/xdg-cache`
(outside-repo scratch) was required — exactly the prerequisite the ACT
anticipated.

| Tool | Version | Store path |
| --- | --- | --- |
| dafny | **4.11.0** | `/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny` |
| z3 | **4.16.0** | `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3` |
| node | **v22.22.3** | `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node` |

`~/.bun/bin/bun` = **1.4.4**. No reinstall, no dependency install, no repin.

---

## 1. QD1 — CTX authorization A/B discriminator (EXECUTED, CLOSED)

Fresh out-of-repo probe (`/tmp/opd02c5-qd1-probe/qd1-ab.ts`, bun 1.4.4, exit 0)
against the **unchanged** production `context-accounting-report.ts`, one
identical synthetic observation on two fresh distinct equal scopes:

```js
{ occurrenceKey: "1", reportedInputTotal: 100,
  requestOccupancy: { state: "single", attemptCount: 1, value: 90 },
  effectiveCapacity: 500, modelId: "7" }
```

| Arm | Coverage | logicalRequests | logicalRequestsCoverage | reportedInput | occupancy |
| --- | --- | --- | --- | --- | --- |
| **A** — `recordContextAccountingObservation` only (no authorization) | `unavailable` | `0` | `unavailable` | coverage `unavailable`, inclusiveTotal `null` | coverage `unavailable`, finalValue `null` |
| **B** — `authorizeContextAccountingScope` returned `true`, then identical record/resolve | `complete` | `1` | `available` | coverage `available`, inclusiveTotal `100` | coverage `available`, finalValue `90`, finalCapacity `500`, finalModelId `"7"` |

Both arms cleaned up via `releaseContextAccountingScope`.

This discriminates **missing owner authorization** from a calculation
regression. Source confirmation: `authorizeContextAccountingScope`
(`context-accounting-report.ts:695-712`) is the sole owner-side admission, and
`accumulatorForScope` (`:729-758`) returns `undefined` for an absent live scope —
observations never mint authority.

### QD1 root cause in the frozen fixture

`ctx01c1.correspondence.ts` drives production **without** owner authorization in
all five trace-driver families — `driveTrace` (~278-291), `driveFold`
(~294-305), `driveCut` (~311-328), `drivePeek` (~334-348), `driveCompaction`
(~351-367) — and in the Q16 registry-pair block (~461-485): each calls
`releaseContextAccountingScope` then records with no
`authorizeContextAccountingScope`. Under CTX-01-C2 semantics every such subject
collapses to `coverage: "unavailable"`. This is a **pre-existing fixture
lifecycle incompatibility**, not an accounting regression, and CTX production is
**not** blamed.

---

## 2. W1a — versioned successor fixture and measured effect

### Fresh Dafny compile of the frozen C1 correspondence harness

```
nix develop path:./tools/formal-verification --command \
  dafny translate js --include-runtime \
  tools/formal-verification/verification/ctx01c1.correspondence-harness.dfy \
  -o /tmp/opd02c5-scratch/ctx01oracle
```

Result: **`Dafny program verifier finished with 17 verified, 0 errors`**
(verification enabled, never `--no-verify`).
Artifact `/tmp/opd02c5-scratch/ctx01oracle.js` — 127843 bytes,
SHA-256 `d71c8120e5bfe227526b474015900a25682380e7e3397e882e5ea0a1108b5c72`.

The compiled oracle requires `bignumber.js`; satisfied with the repository's
**existing** install via
`NODE_PATH=<repo>/tools/formal-verification/node_modules` — no install performed.

### RED — frozen C1 runner against the fresh oracle

`w1a/w1a-frozen-c1-RED-raw.txt` (exit 1):

```
oracle exit: 0
oracle rows: 95
correspondence: compared=95 mismatches=57
```

This reproduces the C4-reported **95 / 57** signature exactly on committed bytes.

### Successor fixture (ADDITIVE, committed)

New file `tools/formal-verification/verification/ctx01c5.correspondence.ts`,
SHA-256 `94d9df3ba4df7f6c985641d08fefa51534a9abc951626247b63ed7dc58cf734f`.
It **imports** the frozen roster (`REGISTERED_CASES`/`REGISTERED_ROSTER`/`CaseKind`)
rather than duplicating it, conserves the identical 95-row population, IDs,
arithmetic, coverage, retirement and identity distinctions (including the
authority-free arms Q05 unobserved and Q09 unidentified), and adds ONLY the
actual owner-side admission:

* `admitLiveSubject(session, incarnationId?)` — `retireContextAccountingScope`
  then `authorizeContextAccountingScope`, **failing closed** (throws) when
  authority refuses;
* `closeSubject(...)` — retires at the real lifecycle boundary.

### Measured effect

| Runner | Oracle | Result |
| --- | --- | --- |
| frozen `ctx01c1.correspondence.ts` | fresh `ctx01oracle.js` | `compared=95 mismatches=57`, exit 1 |
| new `ctx01c5.correspondence.ts` | same fresh `ctx01oracle.js` | `compared=95 mismatches=4`, exit 1 (`w1a/w1a-c5-successor-95-4-raw.txt`) |

**QD1 is closed: 53 of the 57 mismatches were the missing owner authorization.**

### Residual 4 mismatches — ADJUDICATED, not a production defect

All four are field-level differences in which production reports **strictly less
certainty** than the frozen C1 model:

| Row | Oracle | Production | Production cause |
| --- | --- | --- | --- |
| `Q06#0`, `Q15C#0` | `reportedInputPresent=true` | `false` | `overflow=1` (>4096 bound, R06) → `lostEvidence` (`:501`) → `reportedInputCoverage="partial"` (`:523-527`) |
| `Q14B#2` | `reportedInputPresent=true` | `false` | conflicting duplicate → `record.contested=true` (R04) → `lostEvidence` → `reportedInputCoverage="partial"` |
| `Q09#1` | `coverage=complete` | `partial` | `identified:false` → `unidentifiedDeliveries=1`; overall completeness gated on `unidentifiedDeliveries === 0` (C2 **D03**, `:541`) |

These are deliberate, documented, load-bearing production predicates
(`lostEvidence = overflow > 0 || lostPriorEvidence || contested` at `:501`;
C2-D03 at `:541`). They are **not** a calculation regression and **not** a new
production P0. Per ACT §3.3 they are **case-specific C2/R06/R04 premise
expectations**. No row was deleted, no historical expected output was
overwritten, and no row is claimed as a pass.

### Residual-4 successor expectation mapping — DELIVERED with real discriminators

The successor now carries a bounded, case-specific expectation map
(`RESIDUAL_SUCCESSOR_EXPECTATIONS`) with **three real discriminators**
(`proveResidualPremises()`), each driving the real production accumulator twice
with ONLY the predicate under test changed:

```
premise R06-overflow:        proved=true left[overflow=0 reportedInput=available] right[overflow=1 reportedInput=partial] -- lostEvidence = overflow > 0 (:501)
premise R04-contested:       proved=true left[consistent reportedInput=available] right[conflicting reportedInput=partial] -- lostEvidence |= record.contested (:457,501)
premise C2-D03-unidentified: proved=true left[identified coverage=complete] right[unidentified coverage=partial] -- overall coverage requires unidentifiedDeliveries === 0 (C2 D03, :541)
```

An expectation is honoured **only** when the named premise is PROVED and the
production field equals the declared successor value; any other differing field,
or any unproved premise, remains a hard mismatch.

**Strict GREEN** (`w1a/w1a-c5-successor-GREEN-95-0-raw.txt`, exit 0):

```
correspondence: compared=95 mismatches=0
SUCCESSOR_MAPPED Q06#0  field[6]=reportedInputPresent: oracle=true     -> successor=false   (premise R06-overflow)
SUCCESSOR_MAPPED Q09#1  field[2]=coverage:             oracle=complete  -> successor=partial (premise C2-D03-unidentified)
SUCCESSOR_MAPPED Q14B#2 field[6]=reportedInputPresent: oracle=true     -> successor=false   (premise R04-contested)
SUCCESSOR_MAPPED Q15C#0 field[6]=reportedInputPresent: oracle=true     -> successor=false   (premise R06-overflow)
CORRESPONDENCE OK
```

Exactly **4** of the 95 rows carry a mapped field — nothing else is mapped, and
the `mismatches=4` predecessor state is now `mismatches=0` with every difference
attributed to a proved, documented production predicate.

---

## 3. NOT EXECUTED (would be required for D1)

| Item | Status |
| --- | --- |
| W1a residual 4 — premise/expected successor mapping + discriminator | **NOT EXECUTED** |
| W1a — C1 integrated 8/8 successor route; C1 95-row strict GREEN; CTX C2 model/harness/campaign; 58+5+4 vs 29 reconciliation | **NOT EXECUTED** |
| W1b — QD2 compiled transport oracle bound to the real roster (56+25) | **NOT EXECUTED** |
| W1b — QD3 fail-closed single dispatcher, zero consumption before admission, 37 inherited + new controls | **NOT EXECUTED** |
| W2 — per-file transitive `dafny verify`/`audit`, 12 proof mutants / 21 adverse / 10 executable classes / T1–T4 / exact restore / disjoint replay / affected route inventory | **NOT EXECUTED** |
| W3a — integrated A02 nine-path conservation and versioned source admission; native scoped OPD PASS | **NOT EXECUTED** |
| W3b — typed composed subject, independent native acceptance, literal CURRENT | **NOT EXECUTED** |
| W4 — full seal, targeted lint/diff, host gates `repository-hygiene` and `extension-typecheck` | **NOT EXECUTED** |

`QD3` was source-confirmed by the ACT review but **not** independently
re-reproduced here; the C4 final-route admission/consumption defect remains
unrepaired in the qualification harness.

---

## 4. Honest evidence classification

* **Actually executed this session**: custody verification, C1/C4 manifest
  verification, 11 anchor digest re-observations, toolchain re-observation, a
  fresh Dafny compile (17 verified / 0 errors), the frozen C1 RED run (95/57),
  the successor run (95/4), the QD1 A/B probe, and a read of the production
  projection predicates that adjudicates the residual 4.
* **Source observation only**: QD3 admission/comparator dispatch mismatch.
* **NOT claimed**: any native scoped PASS, any independent native acceptance, any
  literal CURRENT, any mutation kill, any replay, any host gate, any production
  change.

`PRODUCTION_DELTA=NONE` — the only repository delta is one additive qualification
fixture plus this ACT's evidence. `EXISTING_FORMAL_MODEL_DELTA=NONE`.
`TWL_DELTA=NONE`. `DEDICATED_TESTBED=NONE`.

---

## 5. Exact reopen condition

Resume W1a at the residual-4 successor expectation mapping (case-specific C2
D03 / R06 / R04 premise + real discriminator), then W1b (QD2/QD3), W2, W3a,
W3b, W4 in the ACT's declared dependency order. Entry HEAD for that resume is
the `SUBJECT_HEAD` committed with this partial.

**No production repair is authorized or required by this ACT.** If a later,
genuinely new production P0 is reproduced, preserve the exact RED and halt for
separate repair authorization.
