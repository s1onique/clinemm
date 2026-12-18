# ACT-CLINEMM-VTK-AA-01-C2 — Gate Receipts

Subject: `19c8feda1bae89b82ab785631171404607a76cd5` / tree `de8f41ca5d89877a56faa43a3f42c5a8cf9f9007` (see `subject.txt`).
Toolchain: Dafny 4.11.0 (repo-pinned), Bun 1.4.4 (`/private/tmp/dev02b02-bin/bun` wrapper -> `~/.bun/bin/bun`).

| Gate | Command (cwd) | Exit | Result | Log |
| --- | --- | --- | --- | --- |
| Formal verify | `dafny verify tools/formal-verification/verification/aa01.auto-approval-authority.dfy` (repo root, via producer) | 0 | 99 verified, 0 errors, 0 timeouts; 72 lemmas; 16 witnesses; required roster 70+16 complete | `aa01-formal.log`, `aa01-formal-verify-receipt.json` |
| Formal audit | `dafny audit ...aa01.auto-approval-authority.dfy` | 0 | 0 findings | `aa01-formal-verify-receipt.json` |
| No-bypass static scan | inside producer (assume/axiom/verify-false/expect/{:verify}/bodyless) | 0 | CLEAN | `aa01-formal.log` |
| Proof mutants M01–M20b | `bun tools/formal-verification/verification/aa01.mutants.ts` (repo root) | 0 | 21/21 KILLED; baseline PASS; restoration PASS; model sha unchanged | `aa01-mutants.log`, `aa01-proof-mutants-receipt.json` |
| Extension typecheck | `cd apps/vscode && bun x tsc --noEmit` | 0 | PASS (no output) | `aa01-typecheck.log` |
| Repository hygiene | `bun run verify:repository-hygiene` (repo root) | 0 | PASS: 19144 tracked paths, 0 ephemeral root fixtures | `aa01-hygiene.log` |
| AA-01 + C1 correspondence + sdk-tool-policies tests | `cd apps/vscode && bun x vitest run --config vitest.config.ts <3 files>` | 0 | 3 files, 51 tests passed | `aa01-tests-aa.log` |
| Canonical VTK adversarial gate | NOT RUN — AA not registered in canonical gate (C3 obligation) | — | NOT ESTABLISHED | — |
| Live / VSIX / operator acceptance | NOT RUN — operator-only | — | NOT LIVE | — |

RED probes (cwd `probes/`, `dafny verify rNN.dfy`): `r01.dfy` exit 4 (1 error, R01 matching-NO assertion); `r02.dfy` exit 4 (1 error, required no-dispatch assertion); `r03.dfy` exit 4 (4 errors); `r04.dfy` exit 4 (1 error, active-identity transition assertion; 4 verified C1-behaviour assertions). Fixture hashes in `probes/probe-hashes.txt`; `probes/base.dfy` = C1 model bytes sha 7019919e...
