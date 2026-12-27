# AA-05-34-C1 — terminal report (disposition: **D2**)

ACT: `ACT-CLINEMM-AA-05-34-C1-PREREQUISITE-EXECUTION-AND-MEASURED-EFFECTIVENESS-CLOSURE-01`
Date: 2026-12-27

## Terminal decision

**D2 — `AA05_34_C1_BOUNDED_EXECUTION_OR_EFFECTIVENESS_QUALIFICATION_GAP`.**

The bounded source repair is delivered and source-qualified at the real seams
(RED reproduced, GREEN observed, gates run). D1 is **not** claimed: the mandatory
paired measurement (W2) and the mandatory formal arm (W3) were not executed, and
the ablation control was not run. Membership plus green tests is explicitly not D1.

## Identities

| Fact | Value |
| --- | --- |
| ENTRY HEAD / tree | `4ba028daffbf8212abebad606e3aa89e50c14b0f` / `b513b2fbef77b00f81463a88204e4979aa5a6358` |
| Predecessor subject named in ACT | `bfdb8b97f1babec6fc6c7401fa93540d9d336da1` / `987857ce7586df6ae54a3d025f6229a3e12112f9` (HEAD had drifted; rebind authorized) |
| Frozen prefix ledger (103 rows) | SHA-256 `ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d` — **MATCH**, unmodified |
| Frozen parent corpus (108 rows) | expected `bfe3fb99…477fad` — **NOT AVAILABLE** in the operator-authorized workspace (`clinemm`); not created, not modified |
| `CORPUS_DELTA` | **NONE** (by non-mutation) |
| Denominator | 108 (unchanged; five Y rows remain screenshot-observed pending requests, not measured committed waits) |

## Production / test delta

| File | Delta |
| --- | --- |
| `apps/vscode/src/sdk/toolchain-verification-producer.ts` | +1 catalog entry `dafny` (fixed argv `["--version"]`, strict bare-numeric anchored matcher) + disclosure comment |
| `apps/vscode/src/sdk/vscode-run-commands-tool.ts` | consumer roster appends `dafny` (existing five preserved, same order) |
| `apps/vscode/src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts` | 2 stale five-only roster assertions restated as conserved prefix + single successor member |
| `apps/vscode/src/sdk/aa0534c1.dafny-toolchain-readiness.witness.test.ts` | NEW (16 assertions) |
| `.factory/evidence/ACT-CLINEMM-AA-05-34-C1-…/w0,w1,w4` | evidence (this record set) |

Guidance / registration delta: **NONE** (no repo-operations guidance change, no
registration change, no prompt authority). Formal delta: **NONE** — no Dafny
model was added, edited, verified or audited in this cycle.

## RED / GREEN / ablation

| Item | Result |
| --- | --- |
| RED on unmodified source at real seams | **10 failed / 5 passed (15)** — catalog `expected [bun,bunx,node,npx,nix] to deeply equal [… ,dafny]`; producer `unknown_tool_identity`; consumer emitted **no** `tool=dafny` row |
| GREEN after repair (5 suites) | **5 files / 84 tests PASSED**, 0 skipped |
| Ablation control (remove membership, require RED to recur) | **NOT RUN** |

## W2 — paired measured friction panel F01–F07

**NOT RUN.** No paired before/after rows exist. Therefore:

- `WAIT_REDUCTION = NOT_MEASURED`
- approvals delta: **UNMEASURED** (no approval-card saving is claimed)
- process-start delta: **UNMEASURED**
- `LIVE = NOT_OBSERVED`, installed artifact **UNBOUND**, live model adoption
  **NOT_OBSERVED**

## W3 — formal verify / audit / mutants / compiled correspondence

**NOT RUN.**

| Arm | Status |
| --- | --- |
| versioned `dafny` catalog successor refinement | NOT_RUN |
| fresh `dafny verify` | NOT_RUN (dafny was not invoked at all) |
| separate `dafny audit` | NOT_RUN |
| semantic mutants M01–M10 | NOT_RUN (0 killed / 0 survived / 0 invalid / 10 not-run) |
| compiled oracle correspondence D01–D07, N01–N16 | NOT_RUN (0 keys, 0 fields) |
| strict comparator sensitivity controls | NOT_RUN |

No formal predicate was edited; predecessor models and sealed C2/C3 evidence are
byte-preserved.

## W4 — gates and custody

| Gate | Wrapper vs constituent | Result |
| --- | --- | --- |
| repository hygiene | canonical script `factory/scripts/check-repository-hygiene.ts` | **PASS** — `29094 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (blobs=29093, tree entries=33506)` |
| extension typecheck | **constituent leg only**: `tsc --noEmit --project apps/vscode/tsconfig.json` | **exit 0** |
| extension typecheck | canonical wrapper `bun run check-types` (protos + tsc + compat + webview) | **NOT RUN as a wrapper on this host shell** — a composed shell invocation is refused by host policy and `bun --cwd` is not accepted by this bun build. The host `extension-typecheck` obligation is the wrapper authority. |

`SDK_FRESHNESS_REPAIR = NONE` (no stale-artifact symptom reproduced; the parent's
SDK gate evidence is kept distinct and is not reused as a fresh gate).

Custody: the working tree held only the ACT's own changes at commit time; no
stash/worktree/branch operation performed; no push; no VSIX build/package/
install/launch; no dogfood activation.

## Ledger facts

- `AA-05-32` native terminal W02/A05 remains **OPEN/PARKED** — the
  `effectiveContextUnestablished` withholding is untouched and newly asserted for
  the `dafny` row.
- `AA-05-29` publication remains **OPEN/PARKED**.

## Remaining residual and exact next action

1. **W2** — declare the F01–F07 objective manifest and run the paired panel against
   the repaired subject with the real registered tool routing, provider,
   policy/approval and dispatch counters; emit the machine-readable rows and the
   required/avoidable classification, reporting request and approval deltas
   separately.
2. **W3** — author the thinnest versioned successor of the AA-05-24 / AA-05-27
   catalog model proving `old five ∪ {dafny}` with size six and conserved
   predecessor semantics; run fresh `dafny verify` + `dafny audit`; run the ten
   predeclared semantic mutants (M01–M10) with restoration receipts; build the
   compiled oracle harness and the strict keyed panel (D01–D07, N01–N16) with the
   sensitivity controls.
3. **Ablation** — ACT-owned copy with the new catalog membership removed; require
   the same RED to recur; restore and re-run GREEN.
4. **Parent corpus** — re-supply the 108-row AA-05-34 ledger inside the
   operator-authorized workspace so its SHA-256 can be confirmed rather than
   recorded unavailable.
5. **Wrapper typecheck** — run the canonical `bun run check-types` wrapper (all
   four legs) on the committed subject, or accept the host `extension-typecheck`
   obligation as the wrapper authority.

Stop at source delivery: dogfood and VSIX remain operator-owned.
