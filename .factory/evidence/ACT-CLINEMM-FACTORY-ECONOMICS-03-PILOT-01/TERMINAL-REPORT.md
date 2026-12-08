# ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01 — Terminal Report

**Disposition: `BLOCKED_EXECUTION_AUTHORIZATION`**

Frozen source identity: `06c45233a03877a8bda753f4778a15aed6f58651`

---

## 1. What the mission asked, and what was actually established

Mission: determine whether simplifying Factory's procedural instructions reduces inference
expenditure and execution time while preserving independently verified engineering
correctness.

The experiment is **fully specified, its treatment is frozen, and its acceptance oracle is
executable and proven discriminating** — but **neither arm was executed**, so no
expenditure, attempt-count, elapsed-time or correctness comparison exists. The mission
question is **not answered** by this ACT. It is now *answerable* by one authorized pair.

Consistent with the ACT's own rule — *"If execution authorization is unavailable, deliver
the frozen experiment specification and stop"* — the specification is delivered and the
run stopped.

## 2. Delivered artifacts

| Artifact | Path | Identity |
|---|---|---|
| Frozen experiment specification | `.factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01/EXPERIMENT-SPEC.md` | 180 lines |
| Independent acceptance oracle | `…/oracle/accept.ts` | executable, 5 checks |
| Oracle self-check transcript | `…/ORACLE-SELFCHECK.txt` | real exit codes, see §3 |
| Factory Lean treatment (Arm B) | `.factory/acts/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01/FACTORY-LEAN.md` | sha256 `5ae53b56…`, 61 lines, 2,500 B |
| Arm A instruction manifest | `.factory/evidence/…/ARM-A-INSTRUCTION-MANIFEST.md` | sha256 `486fb4b7…`, 116 lines |

## 3. What *was* measured executably

**The oracle discriminates.** Executed against three fixtures before freezing:
correct implementation → `exit=0` (`ACCEPTED`); stub that satisfies only the incumbent
smoke scenario's substring checks (`contains "export"`, `contains "capitalize"`) →
`exit=1` (`REJECTED`); missing deliverable → `exit=1` (`REJECTED`). Transcript:
`ORACLE-SELFCHECK.txt`. This matters because it proves the acceptance oracle is a real
oracle and not a restatement of the arm's own claims.

**The treatment is real and its injection seam is identified.** The incumbent rule loader
(`cline-rules.ts`) resolves `.clinerules` and excludes only
`.clinerules/{workflows,hooks,skills}`, so `FACTORY-LEAN.md` reaches the model in exactly
the position the incumbent rules occupy — no production change required.

**Instruction volume — the input-side variable, not the outcome:**

| Quantity | Arm A (incumbent) | Arm B (Lean) | Delta |
|---|---|---|---|
| Always-loaded procedural bytes | 82,661 (10 files) | 2,500 (1 file) | **−96.98%** |
| Always-loaded files | 10 | 1 | −9 |
| Estimated tokens (bytes/4) | ≈20,665 | ≈625 | ≈−20,040 |
| On-demand surface (held constant) | 169,655 B | 169,655 B | 0 |

This 96.98% figure is a **context-volume fact**, not an economic result. The primary
endpoint — estimated expenditure per independently verified outcome — is **UNMEASURED**.

## 4. Comparative report

Primary endpoint and every secondary endpoint, stated as they actually stand:

| Endpoint | Arm A (incumbent) | Arm B (Lean) | Comparative result |
|---|---|---|---|
| **Estimated expenditure per verified outcome** (primary) | UNMEASURED | UNMEASURED | **no comparison possible** |
| Physical model attempts | UNMEASURED | UNMEASURED | no comparison |
| Input / output / cache tokens | UNMEASURED | UNMEASURED | no comparison |
| Elapsed execution time | UNMEASURED | UNMEASURED | no comparison |
| Time to executable acceptance | UNMEASURED | UNMEASURED | no comparison |
| Operator interventions | UNMEASURED | UNMEASURED | no comparison |
| Administrative tool activity | UNMEASURED | UNMEASURED | no comparison |
| Independent correctness verdict | UNMEASURED (oracle ready, never pointed at an arm) | UNMEASURED | no comparison |
| Instruction volume delivered | 82,661 B | 2,500 B (−96.98%) | **measured** (input side only) |
| Terminal execution status | NOT STARTED | NOT STARTED | — |

The 25% interpretation threshold is **not applicable**: it needs a measured pair. Applying
it to the instruction-volume proxy would be exactly the substitution of a convenient number
for a verified outcome that FEM evidence has already been burned by once.

## 5. Why execution could not proceed (recorded blockers)

Four prerequisites are outstanding, recorded against the execution item:

1. **Explicit operator authorization for paid experimental inference** — one Arm A plus one
   Arm B run. Required by the ACT contract before incurring additional paid usage; not
   granted in this session.
2. **A qualified headless execution path** — this ACT forbids GUI launch, VSIX packaging and
   extension installation, which excludes the debug-harness/extension-host route; `bun run
   cli` has not been qualified for per-arm `.clinerules` injection.
3. **Provider authentication for the pinned `minimax` / `MiniMax-M3`** — no provider
   credential exists in this session's environment, so a run would fail at the provider
   boundary instead of measuring instruction cost.
4. **Per-arm `cline-data` isolation** — required so the FEM analyzer can attribute attempts,
   tokens and cost to the correct arm, and so spec §5 delivery verification is evaluable.

Blocking is the correct outcome rather than improvising: running either arm without (1)–(4)
would have produced an un-attributable, non-comparable pair — expenditure without an arm
identity is not a measurement.

## 6. Recommended decision (one)

**Authorize exactly one pair — one Arm A run and one Arm B run — and execute the frozen
specification verbatim through a headless, per-arm-isolated `cline-data` path; then decide
`POSITIVE`/`NEGATIVE`/`INCONCLUSIVE` on the measured expenditure per verified outcome.**

No successor ACT is initiated here, and no Lean-related production change is justified on
the strength of this ACT: the instruction-surface reduction (−96.98% always-loaded) is a
hypothesis input, not evidence of economy. Cheapening instructions could equally *increase*
expenditure by provoking extra turns, and only a measured pair can distinguish the two.

## 7. Constraints honoured and invariants conserved

| Constraint | Status |
|---|---|
| No production runtime change | Honoured — no tracked production file modified; artifacts live under `.factory/` |
| No new telemetry subsystem or analyzer framework | Honoured — `factory/scripts/economics/*` reused unchanged |
| No changes to TWL, HEP, sandbox or stop authority | Honoured — TWL used only through its normal API |
| No new policy engine | Honoured |
| No weakening of acceptance criteria | Honoured — oracle is **stricter** than the incumbent scenario's `expectedContent` |
| No protected stash modification | Honoured — `git stash list` empty throughout |
| No VSIX packaging / extension install / GUI launch | Honoured — none performed |
| No speculative successor implementation | Honoured — the treatment was supplied by the operator, not authored here |
| No additional review cycle | Honoured |
| Preserve all historical FEM evidence | Honoured — `ACT-CLINEMM-FACTORY-ECONOMICS-01` and `-CORRECTION-01` untouched |

**Safety and correctness invariant conservation:** the treatment contract explicitly
preserves all incumbent runtime safety, operator authority, sandbox, repository trust,
execution ownership, resource containment and verification protections, and states that it
does not authorize bypassing runtime controls. Nothing in this ACT weakened them.

**One correction to the record.** An early census of this session found **no** Factory Lean
artifact anywhere in the repository, and that negative finding was checkpointed. The
operator subsequently supplied the contract, which was then frozen verbatim. The checkpoint
is therefore a true record of that moment, superseded — not contradicted — by the later
delivery.

## 8. Reproduction

```bash
# oracle self-check (no inference, no provider cost)
bun .factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01/oracle/accept.ts \
    --workspace /tmp/lean-oracle-selfcheck/good      # exit 0
bun .factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01/oracle/accept.ts \
    --workspace /tmp/lean-oracle-selfcheck/stub      # exit 1

# per-arm measurement once authorized (spec §9)
bun factory/scripts/economics/factory-economics.ts \
    --cline-data <arm-data-dir> --sessions 12 --out <arm-baseline>.json
```
