# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 — W2 cohort B checkpoint

## Subject
- Head: `3ab414acb2d2566de4ce17650792dffe48b68d7a`
- Tree: `8cb42664880519d47b6fc4d942775a87721bd10f`
- Frozen model SHA-256 (unchanged): `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`

## What was added (source)
- Named first-failing RP-18 discriminators: `RP18_INACTIVE_TEMP_ROOT_NOT_ACCEPTED` / `RP18_INACTIVE_ROOT_MUST_NOT_AUTO_ADMIT` (T02), `RP18_DECISION_USES_PRE_AWAIT_SNAPSHOT` / `RP18_COHERENT_SNAPSHOT_ALLOWS` / `RP18_SINGLE_SNAPSHOT_READ_ONCE` (T04; snapshot coherence asserted before the read-count), `PER_COMMAND_CAPABILITY_LEAK` (S04d neighbor).
- Extra-protection mutants (`families: []`): `PM-RP16-LEAK`, `PM-RP18-EXPIRY`, `PM-RP18-SNAPSHOT`.

## Isolated production-mutation campaign (owned detached worktree `.worktrees/aa01c3c4-pm-c5brun2`)
- Run id `c5brun2`, variants `PM-M18,PM-RP16-LEAK,PM-RP18-EXPIRY,PM-RP18-SNAPSHOT`.
- Baseline and restoration: exit 0, failed 0, skipped 0 PASS.
- 4/4 KILLED at the designated cases with the registered semantic tokens:
  - `PM-RP16-LEAK` → `PER_COMMAND_CAPABILITY_LEAK: expected [ Array(1) ] to be undefined` (S04d neighbor prepare carried the typed create-only root)
  - `PM-RP18-EXPIRY` → `RP18_INACTIVE_ROOT_MUST_NOT_AUTO_ADMIT: expected 'kind=allow approved=true admissions=1' to be 'ask'` (T02)
  - `PM-RP18-SNAPSHOT` → `RP18_DECISION_USES_PRE_AWAIT_SNAPSHOT: expected [] to deeply equal [ Array(1) ]` (T04)
  - `PM-M18` (family M18, incumbent) → `X14_4B_ROOT_SUBSTITUTION_MUST_NOT_GRANT`
- Scoped canonical replay accepted `49fa6ef8412c0af3a93f50688f5896a4c6032ef0fb04f73468e583dc17064fd6`.
- Full AA required-coverage guard still fail-closed (`AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY`).

## Non-qualifying attempt preserved
- `pm-run1` (`c5brun1`, subject `92a0cb00f9a37f195d96ae98a3927e51141870aa` / `7f092055bfad84e9e83ec7f6ba2c18caeed36732`):
  `PM-RP16-LEAK` and `PM-M18` killed; `PM-RP18-EXPIRY` and `PM-RP18-SNAPSHOT` were NOT_KILLED because the
  failing assertion preceded the registered token (T02 failed at a waitFor timeout; T04 failed at the
  read-count assertion). Fixed by the named first-failing discriminators above; preserved as a
  non-qualifying attempt.

## NOT established in this ACT (remaining)
- `SP-MKT-ROOT-DOWNSTREAM`: the downstream backend/profile validation of the host `getconf`
  **raw** root fallback (MKT-2b-v) was NOT driven in this ACT. `RAW_HOST_GETCONF_ROOT` vs
  `CANONICALIZED_AT_BACKEND` remains unobserved; recorded as outstanding, not as a pass.
- Canonical gate regression suite and the broader affected manager/sandbox/policy/parsing suites
  were not executed in this session.

## Gates executed at the map-commit subject (`6d54b07b8264b7ae65143fa9530164d938560436` / `e1de879c9be2a797e55518772852cecb843f125b`)
- `apps/vscode` `bun run lint` (biome + proto lint): exit 0.
- `apps/vscode` `bun run check-types` (protos + tsc + compat + webview): exit 0.
- `bun run verify:repository-hygiene`: PASS (20548 tracked paths, 0 ephemeral root fixtures).
- Dedicated C5 suite (source-bound config): 51/51 passed, 0 skipped.

## Evidence class / limits
- REAL_PRODUCTION_SEAM with controlled backend/supervisor injection. No OS spawn, no native
  Seatbelt enforcement, no VSIX/UI, no analyzed-command execution.
- Full AA remains D6: RP-03, RP-13 canonical integration, SP-P06-A2-A7-SCOPE, machine joins and
  final four-layer adversarial gate are outstanding.
