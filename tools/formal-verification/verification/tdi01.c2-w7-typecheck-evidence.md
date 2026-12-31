# ACT-CLINEMM-TDI-01-C2 — W7 extension typecheck repair evidence

Bounded record of the two C2-owned TypeScript diagnostics reported by the
`apps/vscode` `check-types` gate on the committed subject, the two repairs that
removed them, and the exact verification receipts obtained.

This is **NOT** a final-gates green record. W3 (Dafny verify/audit), W4
(compiled correspondence), W5 (paired mutants), W6 (native CQ CURRENT) and W7
(regressions, launch discriminator, exact-final host gates) remain open; see
the unresolved-obligations section at the end.

## 1. Subject

- Committed subject the gate ran against: `eb04cf9a` (short). Working tree on
  top of it carried the two typing repairs described in §3 at the time of the
  passing run.
- Runner: repository `packageManager` `bun@1.4.2` is pinned; the observed
  Bun on this host is `1.4.4` at `~/.bun/bin/bun`, which is the tool actually
  executed. `~/.bun/bin` is not on the admitted PATH, so it is prepended inline
  (`PATH="$HOME/.bun/bin:$PATH" ~/.bun/bin/bun run check-types`). `bunx` is not
  present in `~/.bun/bin`.

## 2. Diagnostics observed

First run (log since removed by `/tmp` cleanup; the diagnostics were
re-captured, see below) reported two C2-owned errors:

1. `apps/vscode/src/sdk/toolchain-dependency-binding.ts(398,22): error TS18048:
   'cached' is possibly 'undefined'.`
2. `apps/vscode/src/sdk/__tests__/tdi01c2.composition-shared-binding.witness.test.ts`
   — tuple-index error on `mock.calls[0][1]`, because the mock
   `mockCreateVscodeExtraTools` was declared with a zero-argument signature.

Re-capture on committed `eb04cf9a` after the witness repair
(job `cmd_mybwzvj74ml15pf2`, log `/tmp/c2-tc4.log`): `EXIT=2`, and the ONLY
remaining diagnostic was

```
16:src/sdk/toolchain-dependency-binding.ts(398,22): error TS18048: 'cached' is possibly 'undefined'.
```

confirming the witness diagnostic was gone.

## 3. Repairs applied

1. `apps/vscode/src/sdk/__tests__/tdi01c2.composition-shared-binding.witness.test.ts`
   — `mockCreateVscodeExtraTools` now declares parameter positions
   (`vi.fn(async (..._args: unknown[]) => [] as unknown[])`) so the witness can
   read argument index 1 of the real `createVscodeExtraTools(mcpHub, options)`
   call. No assertion or discrimination was changed: the witness still observes
   the provider the REAL host hands to the tool layer.
2. `apps/vscode/src/sdk/toolchain-dependency-binding.ts` — the narrowed cache
   record is captured in a local `const snapshot = cached` before the
   `every(...)` callback, because TypeScript does not preserve the narrowing of
   a mutable `let` binding inside a closure. The revalidation logic itself is
   unchanged: unique current admitted-directory match → same lookup path → same
   canonical target (`realpathSync`) → same exact executable content digest. The
   exact-identity pin (`tool_content_mismatch`, checked before any version probe)
   and the unpinned-requirement refusal (`tool_requirement_unpinned`) are
   untouched.

## 4. Verification obtained

`cd apps/vscode && PATH="$HOME/.bun/bin:$PATH" ~/.bun/bin/bun run check-types`
(job `cmd_mybx1m11mqhqbszn`, log `/tmp/c2-tc5.log`):

```
EXIT=0
```

with zero `error TS` lines.

## 5. Verification NOT obtained (honest status)

- **Vitest regression re-run: NOT_EXECUTED.** Repeated `run_commands`
  invocations for the three suites (`tdi01c2.production-cutover-and-identity`,
  `tdi01c1.production-composition-and-identity`,
  `tdi01.deterministic-toolchain-injection`) returned
  `authority_not_established`, which is a host command-authority refusal, not a
  test result. `bunx` was also confirmed absent from `~/.bun/bin`. The last
  recorded runner state therefore remains the one captured in
  `tdi01.c2-w2-resolver-evidence.md` (3 files / 30 tests GREEN at commit
  `94c764d0` with the C1 call sites pinned) and
  `tdi01.c2-w2-composition-evidence.md` (R-C2-02 witness RED: observed provider
  provenance `default-ambient` instead of `configured`, at commit `eb04cf9a`).
  Neither receipt re-establishes the suite state on the repaired working tree.
- **Commit: NOT_EXECUTED.** The two typing repairs are uncommitted working-tree
  edits at the time of this record; `git` could not be invoked while command
  authority was refusing.

## 6. Unresolved obligations (D2 residual)

- R-C2-01 (controller → lifecycle → host composition, `SdkController.ts:3563`
  constructs `SdkSessionLifecycle` without `trustedToolchainSelection`) remains
  structural corroboration only — not an executed RED.
- R-C2-02 repair (one authoritative shared receiving binding, host verification
  provenance no longer `default-ambient`) not implemented; witness RED at
  `eb04cf9a`.
- W3 Dafny verify/audit: blocked — `z3` absent from the admitted PATH (flake
  pins `pkgs.z3`, expected 4.16.0). `dafny 4.11.0` present.
- W4 compiled correspondence, W5 paired mutants: not executed.
- W6 native CQ CURRENT: blocked — `node` absent from the admitted PATH (flake
  pins `pkgs.nodejs_22`; repo `engines.node >= 22`).
- W7 final gates on the exact final committed subject: not executed.
- Vitest regression re-run and the commit of the two typing repairs: blocked by
  `authority_not_established` from `run_commands`; reopen by re-issuing the
  three Vitest suites (via the repository Vitest binary) and committing once
  command authority is available.

Historical C1 qualification counts (Dafny 84/0, audit 0, harness 2/0) are
**historical observations**, not qualification of C2.
