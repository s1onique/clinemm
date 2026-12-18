# ACT-CLINEMM-VTK-AA-01-C1 — Gate Receipts

Subject: `20e9fec2e3110d336ab33af640f3d2a86be42529` (tree `0f81a64645a3e452932cc2b958ec2426baf75590`)

| Gate | Command (cwd) | Exit | Result |
| --- | --- | --- | --- |
| Formal verify | `dafny verify tools/formal-verification/verification/aa01.auto-approval-authority.dfy` | 0 | 43 verified, 0 errors, 0 timeouts (Dafny 4.11.0) |
| Formal audit | `dafny audit tools/formal-verification/verification/aa01.auto-approval-authority.dfy` | 0 | 0 findings |
| No-bypass static scan | `aa01.formal-verify.ts` (no assume/axiom/verify false/expect) | 0 | CLEAN |
| Proof mutants M01–M10 | `bun tools/formal-verification/verification/aa01.mutants.ts` | 0 | 10/10 KILLED; baseline PASS; restoration PASS; model sha unchanged |
| Production causal reversion M-CAUSAL | `bun tools/formal-verification/verification/aa01.causal-reversion.ts` | 0 | baseline PASS; mutant exit 1 discriminator present; restoration PASS; source sha unchanged |
| Extension typecheck | `cd apps/vscode && bun x tsc --noEmit` | 0 | PASS |
| Repository hygiene | `bun run verify:repository-hygiene` (repo root) | 0 | PASS: 19069 tracked paths, 0 ephemeral root fixtures |
| AA-01 + C1 correspondence + sdk-tool-policies | `cd apps/vscode && bun x vitest run --config vitest.config.ts <3 files>` | 0 | 3 files, 51 tests passed |
| session-autonomy (scoped baseline) | `cd apps/vscode && bun x vitest run ... sdk-interaction-coordinator.session-autonomy.test.ts` | 1 | 22 passed, 1 pre-existing edit-only VTK-04 timeout (line 137) — not AA-owned |
| Canonical VTK adversarial gate | NOT RUN (AA not registered in canonical gate) | — | NOT ESTABLISHED |
| Lint | NOT RUN in this slice | — | NOT ESTABLISHED |
