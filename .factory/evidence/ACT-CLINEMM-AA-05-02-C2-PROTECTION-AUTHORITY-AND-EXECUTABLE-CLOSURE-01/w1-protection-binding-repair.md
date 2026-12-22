# W1 — Bounded protection-binding repair (production delta + GREEN necessity)

## Production delta (additive, one production file)

`apps/vscode/src/sdk/scoped-integrity-host.ts`:

- Added `SCOPED_INTEGRITY_PROTECTION_OPERATION_CLASS = "in_host_native_read"`,
  `ScopedIntegrityProtectionEvidence { boundary, enforces, inForce }` and
  `deriveProtectionInForce(evidence)` (fail-closed: absent / wrong operation class /
  not in force ⇒ `false`).
- `VscodeScopedIntegrityHostOptions` gains the optional
  `resolveProtectionEvidence?: () => ScopedIntegrityProtectionEvidence | undefined`,
  resolved at USE time (inside `resolveAuthority`, after the liveness / epoch / root /
  owner / trust checks) and wrapped in try/catch (a throwing evidence source = absent).
- `resolveWorkspaceTrust() === true` is retained as a SEPARATE PREREQUISITE
  (`if (options.resolveWorkspaceTrust?.() !== true) return undefined`) and can never
  set `protectionInForce`.
- `protectionInForce` is now `deriveProtectionInForce(evidence)`.

No change to: `scoped-integrity.ts` (kernel, frozen), `scoped-integrity-tool.ts`
(typed tool / strict schema), `vscode-runtime-builder.ts`, `vscode-session-host.ts`,
any shell-policy, parser, ALL/ASK/DENY, approval default or containment source.
`vscode-session-host.ts` supplies no `resolveProtectionEvidence` — production has no
independently qualified in-host native-read protection source, so the capability
remains reachable but truthfully REFUSES (`authority_unbound`) with no less-protected
fallback.

## New tests (qualifying subject)

- `apps/vscode/src/sdk/scoped-integrity-protection-authority.c2.test.ts` — 8 focused
  witnesses at the PRODUCTION adapter + typed-tool boundary over a REAL live
  `SessionCodeIntelligenceReadAuthority`:
  1. P0 control: trust=true, protection absent/unknown ⇒ refused, verifiedCount 0,
     authorityApplied false;
  2. trust=false with synthetic evidence ⇒ refused (trust is a separate prerequisite);
  3. evidence for a different operation class ⇒ refused;
  4. evidence not in force ⇒ refused;
  5. trust + matching in-force synthetic evidence ⇒ eligible (`all_verified`,
     correlated taskId/ownerId);
  6. revoked authority ⇒ refused;
  7. protection lost between occurrences (use-time re-resolution) ⇒ second occurrence
     refused, no stale admission;
  8. missing task identity ⇒ refused even with protection evidence.
- `apps/vscode/src/sdk/scoped-integrity-c2-production-observation.test.ts` — the
  production observation producer for the executed model correspondence
  (`C2-R1..C2-R11`); also asserts the protected-resource refusal does not disclose the
  filename and the out-of-scope refusal reports the member reason.

## Focused RED → GREEN (necessity of the repaired binding)

- RED (pre-repair, recorded verbatim in `w0-protection-red.log`):
  `Test Files 1 failed (1) — Tests 4 failed | 4 passed (8)`. With trust=true and no
  protection evidence the production adapter set `protectionInForce = true` and the
  operation returned `all_verified` (admitted) — the semantic substitution.
- GREEN (repaired): `Test Files 1 passed (1) — Tests 8 passed (8)`.
- Exact-subject focused gate (`gate-focused-and-policy.log`): 5 files, 71 tests passed
  (parent 17 integrity + 8 tool + 37 policy + new 8 protection + 1 observation).

## Honest boundaries

- The positive synthetic controls use a SYNTHETIC evidence double
  (`boundary=synthetic-test-double`) inside a test. That exercises the repaired
  binding; it is NOT a production enforcement boundary and no positive production
  admission is claimed.
- No real OS enforcement is claimed anywhere; the repair establishes FAIL-CLOSED
  unavailability, not protection.
