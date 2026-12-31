# ACT-CLINEMM-TDI-01-C2 — W2-B resolver repair evidence

Substrate: `apps/vscode/src/sdk/toolchain-dependency-binding.ts`

TDI01C2_W1_WITNESS_GREEN
C1_RESOLVER_REGRESSIONS_GREEN

## What changed (bounded repair)

The C1 resolver qualified a configured selection from an OBSERVABLE VERSION
string and re-validated freshness by re-stating the PREVIOUSLY RESOLVED
canonical executable. Both are defeated by a lookup that changes while the old
referent stays intact.

1. **A qualified requirement is PINNED.** `ToolchainRequirement` gains
   `expectedIdentity` (lowercase hex SHA-256 of the approved executable
   content). A configured selection that supplies a NAME-ONLY or version-only
   requirement is refused with `tool_requirement_unpinned:<tool>`.
2. **Version is not content identity.** The digest is checked BEFORE any
   version probe, so an unapproved executable is never executed even to read
   its version. Mismatch → `tool_content_mismatch:<tool>`.
3. **Freshness revalidates the CURRENT lookup relation**, not the old
   referent: the bound name must still resolve UNIQUELY, through the SAME
   admitted directory entry, to the SAME canonical target, presenting the SAME
   content identity. A removal, an added earlier shadow, a symlink retarget and
   a same-path replacement all invalidate the cached binding. The cache record
   now carries the canonical admitted projection it was resolved against.

Preserved C1 improvements: nonempty inventory/projection refusal, canonical
projection validation (separator / relative / duplicate / world-writable),
wrong-pinned-version refusal, ambiguity refusal, and the lifecycle forwarding
option.

## Executed evidence

Runner: repository Vitest (`apps/vscode`), config `vitest.config.ts`.

    bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
      src/sdk/__tests__/tdi01c2.production-cutover-and-identity.witness.test.ts \
      src/sdk/__tests__/tdi01c1.production-composition-and-identity.witness.test.ts \
      src/sdk/tdi01.deterministic-toolchain-injection.witness.test.ts

ENTRY (before the repair): C2 witness 5 failed | 1 passed (6).

After the repair: Test Files 3 passed (3) — Tests 30 passed (30), exit 0.

C2 witnesses GREEN: R-C2-03a, R-C2-03b, R-C2-04, A1 (earlier shadow), A2
(same-path replacement); A3 (duplicate canonical projection entry) remains
NOT_REPRODUCED as an incumbent refusal and is preserved.

C1 supersession: the C1 witnesses pinned only the observable version. Their
call sites now pin the exact executable identity as well — the superseded
claim is REPLACED, not erased.

## Honest limits

RESOLVER-SEAM evidence over controlled ephemeral fixtures. No witness claims
an OS-managed sandboxed launch. R-C2-01 (controller→lifecycle wiring) and
R-C2-02 (shared host/managed receiving binding) remain STRUCTURAL
CORROBORATION ONLY and are NOT part of this repair.
