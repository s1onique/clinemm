# ACT-CLINEMM-VTK-AA-01-C3-C3 — W0 admission and extraction-timing disposition

## Admission (verified against actual objects)

- ENTRY HEAD/TREE: `e4c74ecd23c2639f4910df5e85c1a281e4e59acb` / `1b22e523e69805ea9cc17571c2efcaa28d38137f`
- Worktree at admission: clean tracked; no merge/rebase/cherry-pick/bisect state (only a benign `.git/AUTO_MERGE` file present from history).
- Protected stashes present and untouched: `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (stash@{0}), `7e501263a5a52a1793458e4d273ab29f9622461d` (stash@{1}). No reset/pop/push performed.
- Predecessor objects present: `580a3a358` (commit, original AA repair), `79eedb1df` (commit, C3 formal subject), `eb58ade23`/`5a9c0a3e6` (C3-C2 entry), `acec08dd2`/`b7b426d0` (C3-C2 source subject), `81ee7d358`/`52d5321b` (C3-C2 evidence commit), `61a3a949c` (C3-C2 W1 extraction).
- Frozen model `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` sha256 = `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (unchanged, delta 0).
- Accepted repaired `sdk-tool-policies.ts` identity `60f5a365…` resolves at commit `3ec60c675` (C1). HEAD carries `3b9d6c34…` from the later `80f09a6a3` ALS-04 commit — expected progression, not corruption.
- C3-C2 evidence manifest `sha256sum -c SHA-256SUMS`: 18/18 OK (actual committed bytes).

## Baseline (exact command + outcome)

- `cd apps/vscode && bun x vitest run src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c2.e01a-executor-witness.test.ts` → 25/25 PASS (`w0-affected-witness.log`).

## Extraction-timing audit (C3-C2 identified two differences)

### 1. `this.mcpHub` (captured value at constructor registration)

Source-backed immutable: `this.mcpHub` is assigned exactly once, in the constructor
(`SdkController.ts:2262 this.mcpHub = new McpHub(...)`), and never reassigned (read-only
uses at 2290/2722/4292/4947/4953/9000). The registration at `evaluateCommandToolApproval`
(`:2732`) happens in the same constructor after that assignment. Captured value at
registration === value at every later evaluation point. **Equivalent — no correction.**

### 2. `this.lastKnownWorkspaceRoot` (value captured at entry vs read after awaits)

Original private `buildPathAuthorityEvidence` read `this.lastKnownWorkspaceRoot` AFTER
`await getWorkspacePaths()` / `await getWorkspaceRoot()` (`6fc12b891^` line 5291:
`const cwd = this.lastKnownWorkspaceRoot ?? workspaceRoots[0]!`). The extracted builder
received a VALUE at entry. The fallback branch calls `getWorkspaceRoot()` which mutates
the field (`SdkController.ts:5185/5191`), so a stale anchor captured at entry won over
the freshly resolved fallback root on the fallback path.

Disposition: **reachable divergence reproduced by source analysis; narrow P1 correction
applied.** The builder now takes `getLastKnownWorkspaceRoot: () => string | undefined`
and evaluates it at the ORIGINAL post-await point; the controller passes
`() => this.lastKnownWorkspaceRoot`; the C3-C2 witness passes `() => workspaceRoot`.
The single fresh-read temporary-root snapshot invariant is untouched (temp roots still
read once at the top and threaded identically to evidence + auth).

Executable witness: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3.extraction-timing.test.ts`
(defines distinct valid on-disk anchors `stale-anchor` / `fallback-root`, deterministic
deferred workspace resolution, asserts `evidence.cwd === fallbackRoot` — a value captured
at entry would yield `staleAnchor`).

Outcome: 2/2 PASS; C3-C2 witness conserved 25/25 PASS (`w0-affected-witness.log` 27/27).

## Source gates on this checkpoint

- `cd apps/vscode && bun x tsc --noEmit` → EXIT=0 (`w0-typecheck.log`)
- `bun run verify:repository-hygiene` → PASS 19341 tracked paths, 0 ephemeral root fixtures, EXIT=0 (`w0-hygiene.log`)
