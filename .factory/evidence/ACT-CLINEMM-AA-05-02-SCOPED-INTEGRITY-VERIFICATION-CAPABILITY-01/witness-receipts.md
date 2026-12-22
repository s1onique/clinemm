# Witness receipts (module-level) and gate logs

Evidence class: **REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (unit/module level), NOT LIVE**.
The capability tests run against disposable inert temp fixtures; the digests are produced by
`node:crypto` and independently by `shasum -a 256` (see `oracle/expected.sha256`).

## Focused capability tests — `gate-focused-tests.log`

`vitest run src/sdk/scoped-integrity.test.ts` → **17 passed (17)**, exit 0, on committed subject
`96a2bf749258de9ebdf31cf69075c23c0b0a045b`.

| Family | Test | Observed |
| --- | --- | --- |
| P3 | known matching digests verify, aggregate all_verified | verifiedCount=2, status all_verified |
| P1 equivalent | manifest verification yields per-member verified | verifiedCount=2, 2 members |
| P2 equivalent | verification outcome preserved (not shell formatting) | members == ["verified","verified"] |
| P3 | altered expected digest detected | status mismatch, mismatchCount=1 |
| P4 | partial result not aggregate success | verified=1, mismatch=1, status mismatch |
| P4 | malformed expected digest | invalid_input / expected_digest_invalid, status failed |
| P4 | malformed manifest | refused / manifest_malformed |
| P4 | oversized manifest under explicit limits | refused / manifest_oversized |
| P4 | empty request | refused / request_empty |
| P3 | parseManifestText bounded shape only | ok / empty / malformed |
| N1 | out-of-scope file | refused / out_of_scope, verifiedCount=0 |
| N1 | protected resource (`.ssh/id_rsa`) | refused / protected_resource, path NOT disclosed |
| N2 | revoked grant (valid=false) | refused / authority_revoked |
| N2 | unbound authority (empty taskId) | refused / authority_unbound |
| N3 | stale grant epoch | refused / authority_epoch_stale |
| N4 | repeated identical request | identical status/verifiedCount/members |
| N5 | protection not in force | refused / authority_unbound, verifiedCount=0 |

**Honest limitation (W2 at the composed lifecycle seam NOT yet performed):** these are module-level
witnesses. The ACT's W2 asks for the actual production tool registration/authorization and admission
path through the real coordinator/runtime to a counted protected execution seam, with per-occurrence
counts of approval publications and distinct committed waits for P1/P2. That composed-seam witness
(and an executed model→production oracle correspondence) is NOT performed here and is recorded as an
open D2 dimension. No approval-wait count is claimed from these module tests.

## Policy-seam regression — `gate-sdk-tool-policies.log`

`vitest run src/sdk/sdk-tool-policies.test.ts` → **37 passed (37)**, exit 0 (unchanged from AA-05-01).

## Repository hygiene — `gate-repository-hygiene.log`

`bun factory/scripts/check-repository-hygiene.ts` → PASS, 24470 tracked paths, 0 ephemeral root
fixtures, 0 non-portable tracked paths, exit 0 (on committed subject).

## Canonical extension typecheck — `gate-extension-typecheck.log`

First attempt `bun run check-types` → exit 2, 8 errors, all caused by a STALE SDK `dist` that did
not export the AA-04-03 Linux-bubblewrap symbols (`BUBBLEWRAP_BACKEND_ID`,
`createBubblewrapSandboxBackend`, `"bubblewrap-experimental"` not in `SandboxMode`). The source had
them (`sdk/packages/core/src/runtime/sandbox/linux/bwrap-backend.ts`); the built `dist/index.d.ts`
was stale (dated before those commits). 0 errors mentioned `scoped-integrity`.

Using the approved incumbent SDK build/freshness route (`bun run build:sdk`,
`gate-sdk-freshness-build.log`, exit 0) made `sdk/packages/core/dist/index.d.ts` export
`BUBBLEWRAP_BACKEND_ID`. Re-running `bun run check-types` → **exit 0, 0 errors**
(`gate-extension-typecheck.log`, overwritten with the fresh run). No baseline failure was suppressed;
the stale dist was rebuilt with the incumbent route.

## Repository hygiene (re-run) — `gate-repository-hygiene.log`

PASS, 24485 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths, exit 0.
