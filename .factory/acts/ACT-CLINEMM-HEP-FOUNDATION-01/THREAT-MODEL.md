# ACT-CLINEMM-HEP-FOUNDATION-01 — Policy identity and protection boundary

**Workload:** W7 — Policy identity and protection boundary
**Selected language (from W5):** CEL — runtime implementation `cel-js` 0.8.2 (MIT)

Every digest below is **computed**, not asserted. The machine-readable receipt
is `POLICY-IDENTITY.json`, produced by
`tools/hep-qualification/src/run-policy-identity.ts`; this document cites that
receipt so the two cannot drift.

## 1. Reproducible policy identity

The identity is bound from the EXACT source bytes that were compiled and
evaluated. Nothing in the binding is derived from a normalised form.

| Element | Value |
|---|---|
| Hook identity | `context.compaction` |
| Hook contract version | `hep.compaction.shadow.v1` |
| Hook contract SHA-256 | `e982790ddae9162fa47b373038158ace3822eb9d335fd5fbdf39a46389886abd` |
| Policy source path | `tools/hep-qualification/policies/cel/compaction.cel` |
| Policy source size | 657 bytes |
| **Policy source SHA-256** | `f4455928cbe7f81ce19d0727aaad15b9459993d3d0e846fa99fe5a8b2b92a281` |
| Language | CEL |
| Language implementation | `cel-js` 0.8.2 (MIT) |
| Evaluator package | `cel-js@0.8.2` |
| Evaluator artefact (resolved entry point) | `node_modules/cel-js/dist/index.js` |
| **Evaluator artefact SHA-256** | `7c649fa9ff7398eaef58d45608fbf52d4cefdbb69f0a4b29e4a0598bdf2bfa59` |
| Verification domain | 16 states, `EXHAUSTIVELY_VERIFIED_OVER_DECLARED_FINITE_DOMAIN` |
| **Verification domain SHA-256** | `fd500433827ece29e76a2759896a7957ea4629051bc30815ffcce3b946ee4211` |
| **Expected-decision table SHA-256** | `f2e4b8e4f62ce4b1b28e9ecb83593a4c99d94e0dd957891ad60962e50f9bd7a3` |
| **Invariant contract** | `tools/hep-qualification/src/guard.ts` |
| **Invariant contract SHA-256** | `b9fbe4c0f1853960777f32c8a0112e495eeaeb7e80980c93229b7d27bef0e854` |

### Normalised / checked representation identity — NOT CLAIMED

`cel-js` exposes only `evaluate` and `parse`. It produces no normalised or
checked representation, so **no representation digest is recorded and no AST
digest is called a semantic hash**. The equivalence properties that would
justify such a claim were not established, so the identity above deliberately
rests on the exact source bytes only. (Dhall, which was rejected in W5, does
have a native semantic integrity mechanism; that avenue is not available to
the selected candidate.)

### Enabled language surface and host functions — MEASURED

The enabled surface is established by asking the REAL evaluator for host
identifiers and recording what it does with them. All **8 of 8** probes were
`REFUSED`:

| Probe expression | Outcome |
|---|---|
| `Math.PI` | REFUSED |
| `Date.now()` | REFUSED |
| `globalThis` | REFUSED |
| `process.env` | REFUSED |
| `require('fs')` | REFUSED |
| `__dirname` | REFUSED |
| `os.Getenv('HOME')` | REFUSED |
| `readFile('/etc/hosts')` | REFUSED |

Consequently the bound identity declares: **no host functions**, **no import
mechanism**, and **no macros**. The only binding is the hook input record `h`.
This is the *language-level* part of the capability boundary; the host-side

## 2. Threat model

### 2.1 What the acting model actually is

The acting model is the ClineMM agent inside the harness. Its authority is
**repository source modification**: it can read and write files in the
workspace through the ordinary tool surface. It holds **no** authority over the
installed runtime's packaged contents, over the host's decision ownership, or
over the durable evidence and ledger records.

The distinction matters and is applied consistently below:

- **Repository source modification** — reachable by the acting model. A
  protection that relies only on directory naming or convention is therefore
  NOT sufficient, and this ACT does not claim one.
- **Authority over the installed runtime** — not reachable by the acting model.
  The installed artefact's contents are fixed at packaging time.

### 2.2 The eight questions

| # | Can the acting model… | Verdict | Basis |
|---|---|---|---|
| 1 | modify the policy source | **YES (repository)** / **NO (installed)** | The policy is repository content, so the acting model can edit `policies/cel/compaction.cel` like any other file. Its SHA-256 is part of the bound identity, so an edit changes the identity and a host that verifies the digest will refuse it. **No such host exists yet** — see P1 in §4. |
| 2 | modify its declared capabilities | **NO** | Capabilities are declared by the HOST, not by the policy. The admitted surface is measured: `cel-js` exposes no host functions, no imports and no macros, and 8/8 probed host identifiers (`Math`, `Date`, `globalThis`, `process`, `require`, `__dirname`, `os.Getenv`, `readFile`) are refused. A policy cannot widen its own capability surface. |
| 3 | modify verifier rules | **NO (installed)** / **YES (repository)** | The verifier is host-owned: the invariant contract (`guard.ts`, SHA-256 `b9fbe4c0…`), the declared domain (16 states, SHA-256 `fd500433…`) and the independently authored expectation table (SHA-256 `f2e4b8e4…`). All are repository content today, so the acting model can edit them in the repository — but the *installed* verifier is packaged, and the identity binds the verifier's own digest so a changed verifier is a changed identity. |
| 4 | modify the installed evaluator | **NO** | The evaluator artefact is fixed at packaging: `cel-js@0.8.2`, entry point `node_modules/cel-js/dist/index.js`, SHA-256 `7c649fa9…`. The acting model cannot alter the installed package. |
| 5 | modify the trusted host | **NO** | The host owns execution. The candidate decision is advisory and is never applied: W6 witnessed `candidate=COMPACT` against `incumbent=USE_DEFAULT` with `effective=USE_DEFAULT` at the real production seam. The effective decision is the incumbent whatever the candidate says, fails, or times out. |
| 6 | bypass the policy attachment point | **PARTLY** | The attachment point is advisory, so bypassing it does not grant NEW authority — the host's own decision applies. But the seam has documented bypass paths that bypass the *eligibility decision* itself: `manual` and `overflow_recovery` modes proceed regardless (`compaction.ts:1218`, `:1562`), and manual compaction is user-initiated. These are reported in every W6 receipt. |
| 7 | alter verification receipts | **NO (installed)** | Receipts are evidence artefacts written under the canonical evidence directory and the private capture store (`0700`, `private/` subdirectory excluded from diagnostics exports and incident bundles). The acting model has no authority over the installed evidence authority. In this ACT the receipts are produced by an ACT-local tool, so no production evidence authority is touched at all. |
| 8 | invoke the underlying mechanism directly | **YES — and this is not a new privilege** | The acting model can call the compaction seam itself; it does not need the policy hook for that. Because the policy is purely advisory, bypassing the attachment point yields exactly the incumbent behaviour the host would have produced anyway. The policy can only ever be *ignored* — it can never *widen* what the model may do. |

### 2.3 The bound that actually holds

The protection that is genuinely established is **not** a source-layout
convention. It is a chain of measured properties:

1. **The policy is advisory.** `effective = incumbent`, witnessed executably at
   the real production seam (W6).
2. **The policy cannot widen its own capability surface.** Measured: 8/8 host
   identifier probes refused by the evaluator itself.
3. **The policy cannot reach the host's authority.** It has no host functions,
   no imports, no macros, and the only binding is the hook input record.
4. **Identity is bound to exact bytes.** Source SHA-256, evaluator artefact
   SHA-256, contract SHA-256, verification-domain SHA-256 and
   invariant-contract SHA-256 are all computed and recorded, so a substituted
   policy, evaluator, contract, domain or invariant is a *detectable* change
   rather than an invisible one.

part is §3.

## 3. The host-side capability boundary

The language-level surface (§1.2) is only half of the boundary. The host half
is measured by the W3 witnesses and is equally part of the protection:

- **The input contract is host-enforced, before evaluation.** Unknown fields,
  wrong types and missing required fields are rejected before any policy runs
  (witnesses S04, S05, S07). A policy therefore never observes an input the
  contract forbids.
- **The protected invariant is host-owned.** `guardCompactionDecision` rejects
  a forbidden decision independently of the policy, and the verifier and the
  expectation table are authored independently of the candidate policy source
  (witness D5). The invariant contract's own SHA-256 is bound in §1.
- **The host owns execution.** The effective decision is the incumbent
  (witnessed at the real production seam in W6).
- **The host owns the execution limits**: policy source bytes, input bytes,
  collection cardinality, output bytes, compile duration and evaluation
  duration. For the selected `cel-js` these are host-enforced; the `cel-go`
  reference additionally enforces an evaluator-internal cost limit.

## 4. Unresolved isolation requirements — explicit prerequisites for future activation

These are NOT resolved by this ACT. Each is a **prerequisite** that must hold
before any policy may be activated, and none may be waived by convention.

**P1 — No digest-verifying host exists yet.** The identity in §1 is computed by
an ACT-local tool. Nothing in the runtime recomputes the policy source SHA-256
and refuses a mismatch, so repository modification of the policy source is
currently **not detectable at runtime**. *Minimum:* the trusted host must
recompute the source SHA-256, compare it against the digest recorded at
verification time, and fail closed on mismatch.

**P2 — The in-process evaluator has no enforceable evaluation bound.** `cel-js`
evaluation is synchronous and in-process; a wall-clock check performed after
it returns cannot stop it. The ACT's own rule applies: a timeout that leaves
synchronous computation running is not an execution bound. *Minimum:* evaluate
in a terminable worker, or adopt the `cel-go` subprocess whose evaluator
enforces a cost limit.

**P3 — No policy host exists in production.** The shadow witness lives entirely
in the ACT-local tool: no policy is installed, no policy attachment point
exists in the production runtime, and no activation path exists. *Minimum:* an
attachment point that is DEFAULT_OFF, explicitly opt-in, bounded, removable,
semantically inert when disabled, and incapable of applying a candidate
decision.

**P4 — Verification receipts have no integrity chain to a trusted root.** The
receipts produced by this ACT are ordinary files. *Minimum:* receipt integrity
must be established by the EXISTING PCK/FWL evidence authority rather than by
a new telemetry subsystem.

**P5 — The selected implementation provides no static type checking.** Type
errors surface at evaluation, not at compile. *Minimum:* a policy may be
admitted only if it satisfies the host input contract and passes the
finite-domain verification; the host must never rely on the language for type
safety.

## 5. Scope and limitations

- This ACT does **not** build the complete isolation mechanism, and does not
  authorise production activation.
- The threat model is **prospective**: no policy is installed and no policy
  host exists, so rows 1 and 3 of §2.2 are statements about repository
  reachability versus authority over the installed runtime.
- Row 6 (bypassing the attachment point) describes the host's own
  `manual`/`overflow_recovery` modes; bypassing an advisory hook yields the
  incumbent behaviour and grants no new privilege.
- **No claim is made that CEL is production-ready.** The qualified claim is
  that CEL satisfies the declared safety and verification contract as measured
  in this ACT.
- The Dhall native semantic integrity mechanism remains an avenue for a future
  candidate; it was not available to the selected candidate.
