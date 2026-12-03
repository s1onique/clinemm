# ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — terminal report

**Epic:** HEP-02
**Authorization:** C1: GO
**Predecessors:** `ACT-CLINEMM-HEP-FOUNDATION-01`,
`ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01`
**Evidence root:** `.factory/acts/ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01/`

## 0. Terminal disposition

# `HEP_TRUSTED_HOST_QUALIFIED_OPERATOR_POLICIES_ONLY`

The trusted policy host satisfies the admission, execution and
decision-authority invariants of this ACT. Its supported policy trust class is
**operator-approved policies only**. Arbitrary agent-authored policy
admission remains **prohibited**, because OS capability isolation could not be
established in the target environment (§5).

Read this disposition narrowly and exactly as written. It says that the host
is qualified **for explicitly approved policies**. It does **not** say that
any policy is installed, that any policy is activated, that the production
compaction path consults a policy, or that agent-authored policies may be
admitted. None of those is true, and none is claimed.

The disposition is **not** `HEP_TRUSTED_HOST_QUALIFIED`, because the ACT
requires OS capability containment to be established before the broader trust
class may be claimed, and the measurement in §5 shows it is not. It is
**not** `HEP_TRUSTED_HOST_PARTIAL`, because every mandatory invariant of the
admission, execution and decision-authority surfaces is established and
witnessed. It is **not** `HALT_REPOSITORY_AUTHORITY`, because repository
identity was discovered and both predecessor evidence trees were conserved
byte-for-byte (§1).

## 1. Repository authority and predecessor conservation

```text
ENTRY_HEAD   = 0e1c6163f278eb116d939a80d0d20868ba43c443
ENTRY_TREE   = fee8ea14311479a545d7b4476a2f8100e13a4996
BRANCH       = main
```

```text
shasum -a 256 -c .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01/SHA256SUMS
  -> 11 of 11 artefacts OK, 0 mismatches, 0 missing
git status --short .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01 \
                .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01
  -> empty (neither tree was modified)
```

The predecessors' dispositions were carried forward, not re-derived:
`HEP_CEL_EXECUTION_BOUNDARY_QUALIFIED`, evaluator
`@marcbachmann/cel-js@8.0.0`, with OS capability isolation explicitly not
established. **Language and evaluator selection were not reopened.**

`leamas ledger validate` → `ledger validation PASSED` at entry. The
repository hygiene gate → `PASS: 15795 tracked paths, 0 ephemeral root
fixtures`.

The full reconnaissance — extension-host runtime, packaging configuration,
PCK/FWL evidence authorities, task identity, diagnostic transport, the
agent-modifiable scope, and the explicit definition of the operator-controlled
admission boundary — is in `W0-REPOSITORY-AUTHORITY.md`.

The scope of this ACT's changes, against the predecessor's HEAD:

```text
.factory/acts/ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01   (this ACT's evidence)
sdk/packages/policy-host                               (the reusable host)
bun.lock                                              (the new workspace package)
```

`git diff --stat 0e1c6163f HEAD -- tools/` is **empty**: the predecessor's
ACT-local tooling was not modified by this ACT.

## 2. The reusable host

The qualified host is a **new standalone SDK package**,
`sdk/packages/policy-host` (`@cline/policy-host`), promoted from the ACT-local
probe `tools/hep-qualification/src/boundary/typed-cel.ts` rather than
duplicated as a second parallel harness.

| Module | Responsibility |
|---|---|
| `src/transport.ts` | the one shared bounded subprocess transport, used for BOTH compilation and evaluation |
| `src/worker.mjs` | the evaluator child: the only place a policy expression is evaluated |
| `src/admission.ts` | trusted admission and identity binding |
| `src/artifacts.ts` | the evaluator artefact closure identity |
| `src/invariants.ts` | the host-owned protected invariants and the declared finite domain |
| `src/host.ts` | the decision authority and the compaction hook consumer |
| `src/isolation.ts` | the isolation discriminator and the capability experiment |
| `src/canary.mjs` | the capability canary script |

The package is flagged `"internal": true` and `"private": true`, so
`sdk/scripts/check-publish.ts` (which publishes every package that is **not**
flagged `internal`) skips it: it is **not published** and **not packaged into
the VSIX**. It is reusable in-repository; it is not a released artefact of
this ACT.

## 3. Qualification results

All witnesses were produced by executable scripts against the **actual**
reusable host, not against a second disposable imitation of it.

| Suite | Result | Evidence |
|---|---|---|
| W1 boundary | **14 / 14 PASS** | `BOUNDARY-WITNESSES.json` |
| W2 admission | **13 / 13 PASS** | `ADMISSION-WITNESSES.json` |
| W3 decision ownership | **8 / 8 PASS** | `DECISION-WITNESSES.json` |
| W4 isolation | **5 / 5 PASS** | `ISOLATION-MATRIX.json` |
| Finite domain | **16 states, 16 matched, 16 applied, exhaustive** | `DOMAIN-RESULTS.json` |

### 3.1 W1 — the promoted evaluator boundary

One shared transport enforces: a closed input schema; declared output-TYPE
checking at admission; strict runtime output validation; source, input,
collection, output and IPC limits; one combined stdout+stderr budget with
buffering **stopped** at the limit; a required schema identity handshake
compared against the host's own digest of the exact schema bytes; explicit
rejection of malformed, missing and contradictory protocol events; host-enforced
compile and evaluation deadlines; child termination and reaping; a bounded
concurrent evaluator count; and no orphaned work on cancellation or disposal.

The **heap witness is corrected**: the violation is a **retained-heap**
allocation (strings held alive by a live array) so the V8 old-space cap is
actually charged — the predecessor's buffer allocation was not charged, which
is why its control aborted for an unrelated reason. A **discriminating
control** runs the same script with the same flag and no allocation and must
exit cleanly, and the **actual failure cause** is read from the child's own
V8 fatal-error output rather than inferred from the exit code. The
classification states that this is a **JavaScript heap** bound and **not** an
RSS limit and **not** OS capability isolation.

The evaluator artefact identity covers the **whole participating closure** —
the worker script, the declared schema file and every module of the resolved
`@marcbachmann/cel-js` package — not an entry-point file alone.

### 3.2 W2 — trusted admission and identity

An admission binds the exact policy source bytes, the hook identity, the
contract version and digest, the evaluator implementation identity **and** the
evaluator executable artefact closure digest, the enabled CEL functions and
features, the verification domain and verifier identity, the invariant
contract identity, and the admission authority and approval state.

The host **never accepts an admission object from a caller**: it resolves the
record itself from an operator-controlled registry directory. The record is
self-digested, so content altered after approval is detected. Verification
runs against **live** identities re-derived by the host immediately before
execution, and the admission is **re-checked** when the result arrives.

Adversarial witnesses cover source substitution, contract substitution,
evaluator implementation substitution, evaluator artefact substitution, forged
admission, revocation, post-approval tampering, unrecognised authority,
verifier identity, invariant contract identity, verification domain and
enabled function set.

**A digest stored beside a mutable artifact is not treated as a trusted
root.** No cryptographic trust anchor exists in this repository, so the
admission boundary is defined explicitly rather than assumed: the authority
is the operator-controlled registry **directory**, which the host does not
write to, and the registry's own integrity is the operator's responsibility.
The host never reads an admission object from the caller, so a
caller-supplied record proves nothing.

### 3.3 W3 — decision ownership

The host **owns** the incumbent decision and the protected invariants. CEL
produces a **candidate only**; the host validates it independently and
computes its own disposition. Invalid, unavailable, stale, unauthorized,
rejected and exhausted candidates all preserve the incumbent exactly, each with
a distinct disposition that is never counted as an applied decision.

Staleness is decided **per scope**, using the repository's existing `taskId` +
`sessionId` + hook name vocabulary, so an unrelated task's invocation never
cancels another task's result.

The selected evaluator's **exact 16-state compaction domain** was re-run
through the trusted host and retained as machine-readable per-state outcomes
in `DOMAIN-RESULTS.json`, compared against an **independently authored**
literal expectation table — **not** the legacy evaluator's finite-domain
receipt.

### 3.4 W4 — isolation discriminator

The five properties are kept **separate**, each with its own status and
statement, rather than collapsed into one claim of "isolation":

| Dimension | Status |
|---|---|
| Language capability containment | **ESTABLISHED** |
| Process lifetime containment | **ESTABLISHED** |
| Memory containment | **ESTABLISHED WITHIN ITS KIND** (JavaScript heap, not RSS) |
| OS capability containment | **NOT ESTABLISHED** |
| Admission and decision authority | **ESTABLISHED** |

## 4. The bounded capability experiment

One experiment ran the **same** canary script twice.

**POSITIVE CONTROL** (unrestricted) — every operation was genuinely reachable
before any restriction:

| Operation | Outcome | Detail |
|---|---|---|
| filesystem read | allowed | read 5297 bytes from `/etc/hosts` |
| network connect | allowed | connected to a host-owned loopback listener |
| process execution | allowed | `/bin/echo` returned `canary` |

**RESTRICTED** (the mechanism that is actually available) — all three denied:

| Operation | Outcome | Detail |
|---|---|---|
| filesystem read | denied | `ERR_ACCESS_DENIED` |
| network connect | denied | `ERR_ACCESS_DENIED` |
| process execution | denied | `ERR_ACCESS_DENIED` |

A denial is only meaningful against a control that proves the operation was
reachable beforehand, which is why the control is a first-class part of the
evidence rather than an aside.

## 5. OS capability containment: NOT ESTABLISHED, and what follows

The macOS Seatbelt binary `/usr/bin/sandbox-exec` **exists** on this host, but
applying even a trivial profile **fails**:

```text
sandbox-exec: sandbox_apply: Operation not permitted   (exit 71)
```

A profile that cannot be applied is **not a sandbox**, so availability was
**probed**, not inferred from the presence of the binary.

The Node permission model **was** available (target runtime `node v26.0.0`)
and did deny all three canaries. It is recorded as **DEFENCE IN DEPTH** and is
explicitly **not** claimed as an adversarial JavaScript sandbox and **not** as
an OS capability boundary on its own.

**Consequence.** OS capability containment is **NOT ESTABLISHED**, the child
is not confined by the operating system, and the supported trust class is
therefore **operator-approved policies only**: arbitrary agent-authored
policy admission remains **prohibited**. No unrestricted agent-authored
policies were activated, and no privileged system configuration was changed.

## 6. Measurements, identities and gates

### 6.1 Latency and resources

Measured over 20 iterations on the actual host (`MEASUREMENTS.json`). The
evaluator's **own** execution time and the total **host-visible** latency are
reported **separately**: they are different quantities.

| Phase | Host-visible p50 / p95 | Evaluator p50 / p95 |
|---|---|---|
| admission compile | 88.97 ms / 103.91 ms | — |
| evaluation | 117.02 ms / 218.48 ms | 1.19 ms / 1.57 ms |

The evaluator's own execution time is ~1 ms; the host-visible latency is
dominated by spawning and reaping the child process, which is the price of
the containment boundary, not of the policy.

Child resource footprint: RSS p50 ≈ 57.5 MB, max ≈ 59.1 MB, under the
256 MiB V8 old-space cap. This is a **measurement**, not a limit: the child
still runs as the same user.

A dedicated 40-iteration run confirmed **0 of 40** evaluations were killed by
the 200 ms evaluation budget, so the p95 above is end-to-end host latency
(compile + evaluate), **not** a budget overrun.

### 6.2 Exact dependency and artefact identities

```text
Evaluator implementation   @marcbachmann/cel-js@8.0.0  (MIT)
Package version           8.0.0
Artefact closure digest   c37954ea4cbca142ce73edc78ceb3818b3d73e5e75593542c9eb9f72c42de1f9
Closure file count        25   (worker.mjs + schemas.json + the whole cel-js lib closure)
CEL module digest         486dc944dd07a6530d793e2b704140ccbb47a0e98a64dc8501fccbd3e4da30a5
Evaluator runtime         node v26.0.0
Host runtime (witnesses)  bun 1.4.4
```

The per-file closure listing (path, SHA-256, size) is in
`MEASUREMENTS.json`. The closure is bound into every admission record, so an
evaluator substitution is detected even when the version string is unchanged.

### 6.3 Applicable test, typecheck and packaging evidence

| Gate | Command | Result |
|---|---|---|
| Package unit suite | `bun --filter '@cline/policy-host' test` | **12 passed / 0 failed** |
| Package typecheck | `tsc --noEmit -p sdk/packages/policy-host/tsconfig.json` | **exit 0, 0 diagnostics** |
| Package build | `bun --production -F '@cline/policy-host' build` | **exit 0** |
| SDK build gate | `bun run build:sdk` | **exit 0** |
| Workspace typecheck | `bun --filter '@cline/policy-host' typecheck` | **exit 0** |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | **PASS**, 15795 tracked paths |
| Ledger validation | `leamas ledger validate` | **PASSED** |
| Predecessor evidence | `shasum -a 256 -c …/SHA256SUMS` | **11 of 11 OK** |

### 6.4 CUE reproducibility: RESTORED

The predecessor recorded five failing tests in `tools/hep-qualification`
because the CUE CLI binary was absent from the checkout: the adapter resolves
`tools/hep-qualification/.bin/cue`, and `.bin/` is git-ignored, so a fresh
checkout has no CUE binary and the CUE candidate cannot compile a policy
(`cue_vet_error`).

This ACT **restored** that reproducibility rather than leaving it classified
as an environment failure: the `cue` CLI v0.4.1 (the exact version the
predecessor qualified) was built from source with the available Go toolchain
and installed at the git-ignored `.bin/cue` path. The suite now reports:

```text
32 pass  0 fail   (previously 27 pass / 5 fail)
```

**CUE was therefore not a blocker for CEL host qualification**, and it is
recorded as restored rather than waived. The binary is git-ignored, so it is
not a tracked artefact of this ACT; a fresh checkout still needs the same
build step, which is a property of the tool's own `.gitignore`, not of this
ACT.

## 7. Defects found and corrected during this ACT

Every one of these was found by an executable witness, and none is hidden.

| # | Defect | Where | Correction |
|---|---|---|---|
| 1 | A revoked, tampered or foreign-authority admission record was **masked** by an older approval, because verification resolved only the first matching record | `src/admission.ts` | the lookup returns **all** matching records and verification fails closed across them — a revocation bypass |
| 2 | `liveIdentities()` read the live contract revision **twice**, so a revision changing between the two reads produced an internally inconsistent identity | `src/host.ts` | the revision is read exactly once |
| 3 | The transport checked the admissible-**action** enum, making the host's semantic validation redundant and unobservable | `src/transport.ts` | the transport enforces only the declared output **type**; semantic admissibility is the host's judgement |
| 4 | The W1 slow-policy witness used a policy whose runtime was **not** measured in the child process | witness script | the policy size is chosen from a **measured** child-process run |
| 5 | The W4 mechanism-availability probe ran the canary itself, conflating "mechanism unavailable" with "operations denied", and reported a **false negative** | `src/isolation.ts` | the probe is a trivial start-up check |
| 6 | The W4 canary created its own loopback listener, which throws **asynchronously** under a permission model and crashed the canary instead of reporting | `src/canary.mjs` | the **host** starts the listener and passes its port, so a policy denial surfaces as a catchable error distinguishable from a peer refusal by its code |
| 7 | The new package had **no `build` script**, which broke the `bun -F './sdk/packages/*' build` SDK gate with exit 1 | `package.json` | the package now builds like its siblings (`bun.mts` + `tsconfig.build.json`) |
| 8 | The artefact-closure resolution used `import.meta.resolve` on a **non-exported** `./package.json` subpath, which threw under a bundler (Vite) although Bun tolerated it | `src/artifacts.ts` | resolution goes through `createRequire(...).resolve(...)` on the package's exported entry point |

## 8. Explicit non-claims

Stated plainly, because a terminal disposition is easy to over-read:

- **No policy was installed.** The registry used by the witnesses was a
  temporary directory, removed after each run.
- **No policy was activated.** The compaction hook contract was exercised
  inside the witnesses; no decision reached any production code path.
- **No production attachment was created.** No production source file imports
  `sdk/packages/policy-host`; the package is not published and is not
  packaged into the VSIX.
- **No production source file was modified.** The diff is confined to
  `sdk/packages/policy-host/`,
  `.factory/acts/ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01/` and the workspace
  lockfile.
- **The predecessor's frozen evidence was not modified.** Verified in §1.
- **OS capability isolation is NOT established.** §5.
- **No RSS limit is claimed** from the V8 old-space cap. §3.1.
- **No adversarial JavaScript sandbox is claimed** for the Node permission
  model. §5.

## 9. Closure

| Work item | Result |
|---|---|
| **W0** — authority and production reconnaissance | **SATISFIED.** Repository identity, predecessor conservation, runtime, packaging, PCK/FWL authorities, task identity and diagnostic transport recorded; the operator-controlled admission boundary explicitly defined. |
| **W1** — promote the evaluator boundary | **SATISFIED.** One shared bounded transport; the heap witness corrected; 14/14 witnesses. |
| **W2** — trusted admission and identity | **SATISFIED.** Full identity binding; fail-closed across all matching records; 13/13 adversarial witnesses. |
| **W3** — decision ownership | **SATISFIED.** The host owns the incumbent and the invariants; 8/8 witnesses; the 16-state domain reproduced through the trusted host. |
| **W4** — isolation discriminator | **SATISFIED.** Five dimensions separated; one bounded capability experiment with a positive control and denied canaries; OS capability containment classified as NOT ESTABLISHED. |
| **W5** — qualification and closure | **SATISFIED.** All gates run, identities recorded, observations reconciled, evidence committed in increments. |

**Terminal disposition: `HEP_TRUSTED_HOST_QUALIFIED_OPERATOR_POLICIES_ONLY`.**
Production attachment remains pending.

### 9.1 The smallest reopen condition

If OS capability containment is later established — for example on a host
where a Seatbelt profile can actually be applied — the trust class can be
reconsidered, and only then. The experiment in §4 is the gate, and it is
re-runnable: `bun sdk/packages/policy-host/scripts/run-isolation-witnesses.ts`.

### 9.2 Evidence digests

```text
335750976617a65e8b0a9d430e7a576ad043aecdfec5628e0b4c4fb76f78d323  ADMISSION-WITNESSES.json
a587977953f7c6522857f250fbb8ead79b30642f0f6600c92ed1b7a35b47f971  BOUNDARY-WITNESSES.json
310bc64e1b2e0ab31dddefdae078df6a3a6216c1505ef6d06a7595bc240ec95e  DECISION-WITNESSES.json
67cd34d4100484fe7e0f369393c8d202ca0d212b8b15141c78f8931529295470  DOMAIN-RESULTS.json
d78f8cfbf5eb2ed99b8d568ecc171dfba752fa0b8ff557ececb3eb38cd930e52  ISOLATION-MATRIX.json
a74bc00bdc7c077c6a1d4c5dab62e7e221038158bdfcdf275af9b49b4e3d8dfb  MEASUREMENTS.json
```

The evidence JSON files are regenerated artefacts: re-running a witness
reproduces the same verdicts, with timings that vary between runs. The
**verdicts** and the **boundary reached** are the stable claims; the
millisecond figures are measurements of one run.


