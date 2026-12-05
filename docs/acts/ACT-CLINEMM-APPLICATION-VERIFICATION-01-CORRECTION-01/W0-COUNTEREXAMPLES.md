# W0 — Reproduced counterexamples against the predecessor implementation

**SUBJECT of the reproduction:** the predecessor implementation committed in `f78625dd4`
(`ACT-CLINEMM-APPLICATION-VERIFICATION-01: project-local verify-clinemm skill, feature map,
pilot driver and independent verifier`) and closed in the canonical ledger by `f234b3819`.

**Probe:** `apps/vscode/src/dev/verify-clinemm/__tests__/w0-counterexamples.probe.test.ts`
**Captured run:** `evidence/w0-counterexample-probe.txt` — **15 passed (15)**.

Every probe test asserts that the DEFECT IS PRESENT. A green probe run therefore means
"the defect reproduced", not "the behaviour is correct".

**Reproduction command:**

```bash
cd apps/vscode
bunx vitest run --config vitest.config.verify-clinemm.ts \
  src/dev/verify-clinemm/__tests__/w0-counterexamples.probe.test.ts
```

---

## R1 — TWL contradiction

| Id | Counterexample | Observed on the predecessor |
|---|---|---|
| R1.1 | `itemState` mutated from `verified` to `unverified`, verdict left `verified` | **REPRODUCED** — `verifyPilotEvidence` returned `PASS`. The predecessor never compared the verdict with the item state. |
| R1.2 | `itemState` mutated to `null` | **REPRODUCED** — `PASS`. A missing item state is not treated as a missing observable. |
| R1.3 | Durable committed state availability / revision | **REPRODUCED** — the evidence record's TWL section has exactly the keys `itemState`, `ledgerRevision`, `verdict`. There is **no field at all** for the durable committed state, so a missing or conflicting durable snapshot is not expressible and therefore cannot be judged. |
| R1.4 | Real capture boundary | **REPRODUCED** — driving the REAL ledger seam (`attachTaskWorkLedgerForStartedSession` → REAL Elm kernel → REAL host verifier) shows the durable sidecar really exists and carries the committed revision and the item state (`SidecarTWLSnapshotStore.read`). A durable revision mutated by `+7` was still accepted as `PASS`. |

The durable sidecar lives at `<sessionsDir>/<sessionId>.work-ledger.json` and is deleted with the
scratch root, so the predecessor could not have preserved it even if the verifier had wanted it.

## R2 — Failure-path cleanup

| Id | Counterexample | Observed on the predecessor |
|---|---|---|
| R2.1 | Controlled failure **during drive execution** (injected at `CommandJobManager.start`) | **REPRODUCED** — the modified `HOME`, `CLINE_DIR` and `CLINEMM_EXPERIMENTAL_SANDBOX` were **not restored**; the run-owned scratch root `clinemm-verify-r2-1` **survived**; the failure evidence record was **never written**. The driver's cleanup lives *after* the `try`/`finally`, so an exception skips it entirely. |
| R2.2 | Controlled failure **during binding disposal** (the drive succeeds, so a binding really exists; only the disposal fails) | **REPRODUCED** — the command-manager disposal **never ran** (`dispose` was not called at all) because the binding disposal threw first inside the driver's `finally`; the failure propagated out of `runPilot` and the environment, the scratch root and the evidence were all left behind. One failed disposal therefore **cancels every remaining independent cleanup obligation**. |
| R2.3 | Controlled failure **during command-manager disposal** | **REPRODUCED** — the environment modification survived the failed cleanup and the scratch root survived. |

## R3 — Resource ownership

| Id | Counterexample | Observed on the predecessor |
|---|---|---|
| R3.1 | A **pre-existing** scratch directory for the same logical run id (`clinemm-verify-<runId>`) containing a test-owned sentinel | **REPRODUCED** — the driver adopted the existing directory (`mkdirSync(..., { recursive: true })`) and its cleanup then **deleted the sentinel it did not create**. The logical run id was used as the resource ownership token. |
| R3.2 | Two invocations with the **same run id** into the same evidence destination | **REPRODUCED** — both wrote to the same `<runId>.evidence.json`; the earlier record was **silently overwritten**. |
| R3.3 | Two **different** run ids into the same evidence destination | **REPRODUCED** — both produced their artifact at the same `<evidenceDir>/workspace/pilot-artifact.txt`, so the second run **rewrote the first run's artifact in place**. |
| R3.4 | An evidence destination containing a **space and an apostrophe** (`ev'idence dir`) | **REPRODUCED** — the artifact path was interpolated into a single-quoted shell redirection, the apostrophe **terminated the quote early**, the shell rejected the command (exit 2) and **no artifact was produced at the declared path**. |

All destructive counterexamples used exclusively test-owned sentinel resources under a
`mktemp -d` root. No operator data was touched.

## R4 — Source identity

| Id | Counterexample | Observed on the predecessor |
|---|---|---|
| R4.1 | Subject HEAD mutated to a foreign commit | **REPRODUCED** — `PASS`. The predecessor only checked that `subjectHead` was non-empty. |
| R4.2 | Extension version mutated to `UNKNOWN` | **REPRODUCED** — `PASS`. `UNKNOWN` is a non-empty string, so it satisfied the only check. |
| R4.2b | Extension version mutated to the **empty string** | **NOT_REPRODUCED** — the predecessor's `MISSING_OBSERVABLE` check already rejects an empty version. This half of the hypothesis does not hold and is therefore **not repaired** beyond what the other requirements already require. |
| R4.3 | Elm kernel digest set to `null` (absent) | **REPRODUCED** — `PASS`. The kernel digest was never checked at all, so an unavailable TWL seam was indistinguishable from a bound one. |

## R5 — Independent correlation

| Id | Counterexample | Observed on the predecessor |
|---|---|---|
| R5.1 | Expectations **reconstructed from the evidence under verification** | **REPRODUCED** — a fully substituted foreign record (foreign session/task/job ids, internally consistent) was accepted as `PASS`. The predecessor's `PilotExpectations` carried only ids, and the witnesses derived them from the very record they judged, so the check was circular. |

The predecessor's own witness file demonstrates the circularity directly: `expectationsFor(evidence)`
derives the expectations from the record being verified.

---

## NOT_REPRODUCED (recorded, not repaired)

1. **R4.2b — empty extension version.** Already rejected by the predecessor's
   `MISSING_OBSERVABLE` check.
2. **R3.4 — silent path mis-targeting.** The hypothesis that the artifact would be written to a
   *different* path did not reproduce: the apostrophe makes the shell **reject** the command
   (exit 2). The underlying defect — the path is not safely quoted — did reproduce, and the
   observed manifestation is a failed command rather than a misplaced artifact. The repair must
   make the quoting safe, which fixes both manifestations.

## Consequences for the bounded repair

| Defect | Repaired in |
|---|---|
| R1 verdict/item-state/durable agreement; R4 identity authority; R5 independent expectations | `apps/vscode/src/dev/verify-clinemm/evidence.ts` (W1) |
| R2 failure-path cleanup; R3 ownership, quoting, namespaces | `apps/vscode/src/dev/verify-clinemm/pilot.ts` (W2) |
| Qualification boundary and evidence classification | skill + feature map (W3) |
| Permanent witnesses C1–C9 | `apps/vscode/src/dev/verify-clinemm/__tests__/verify-clinemm.verifier.test.ts` (W4) |
