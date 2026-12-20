# W1 — single bounded repair (F1 / F2)

Subject commit: see `terminal-report.md` (single fix-forward commit on `main`,
parent `e057d234a04df8a8dd8806e7cc7a9460e0110e80`).

## Files changed (ACT-owned only)

| Path | Change |
| --- | --- |
| `tools/formal-verification/status/ci-nix-env.sh` | **new** shared production seam (sourced, never executed): `ci_devshell_path_ref`, `ci_nix_effective_bin_dir`, `ci_nix_bin_dir_is_trusted`, `ci_bind_nix_path` |
| `tools/formal-verification/status/ci-runner-bootstrap.sh` | sources the seam; resolves `DEVSHELL_PATH` against `$ROOT`; binds + hands off the effective Nix directory; repairs the garbled `CQ06_BOOTSTRAP_SUMMARY` quoting |
| `tools/formal-verification/status/ci-admitted-command.sh` | sources the seam; `nix develop "$DEVSHELL_PATH"` instead of `path:./tools/formal-verification` |
| `tools/formal-verification/status/ci-runner-bootstrap.test.ts` | **new** B01/B02/B03 controls (5 tests) |

No workflow change was required: the workflow already puts `bash
ci-runner-bootstrap.sh` in one step and the admitted wrapper in a LATER step, and
the handoff now happens through the documented `GITHUB_PATH` file that Actions
applies to subsequent steps.

## F1 — CWD-independent flake reference (hosted RED)

```bash
ci_devshell_path_ref() {
    local root="${1:-}"
    [ -n "$root" ] || return 1
    case "$root" in
        *[[:space:]]*) return 2 ;;
        /*) ;;
        *) return 1 ;;
    esac
    [ -f "$root/tools/formal-verification/flake.nix" ] || return 3
    [ -f "$root/tools/formal-verification/flake.lock" ] || return 3
    printf 'path:%s/tools/formal-verification\n' "$root"
}
```

- Bootstrap: `DEVSHELL_PATH="$(ci_devshell_path_ref "$ROOT")"` — resolved once,
  against the already-discovered canonical root, BEFORE any `cd`.
- Admitted wrapper: the same call, so both entrypoints address the identical
  committed flake + lock (one flake, one lock, no second flake, no copied
  source).
- Every pinned `nix develop` invocation (identity check, `npm ci`, the
  disposable Elm warm-up, the summary, and the wrapper's `exec`) uses that one
  quoted variable. Quoting is preserved everywhere (`"$DEVSHELL_PATH"`).
- **Space-containing root:** `path:` is a URL-like nix flake reference and a
  root containing whitespace is NOT expressible in it — observed locally:
  `nix develop "path:/…/space dir/formal-verification"` fails with `getting
  status of "<cwd>/path:/…/space dir/formal-verification"` (nix resolves the
  remainder as a plain relative path). The seam therefore REFUSES such a root
  (exit 2) instead of silently retargeting another directory. Shell quoting
  itself is space-safe (the full spaced path reached nix intact in the error
  message). Condition class: **infeasible**, demonstrated with real nix.
- A root without the committed `flake.nix`/`flake.lock` is refused (exit 3); a
  relative root is refused (exit 1).

## F2 — Nix discovery across separate GitHub steps (source-derived, adjacent P1)

`ci_bind_nix_path` runs after normal successful discovery/installation:

1. `ci_nix_effective_bin_dir` derives the directory from the `nix` executable
   actually found on `PATH` (`pwd -P` of its directory) — no install directory
   is assumed.
2. The directory is prepended to `PATH` for the current shell (idempotent).
3. When `GITHUB_PATH` is present, the directory is validated
   (`ci_nix_bin_dir_is_trusted`: absolute, single line-safe token, existing
   directory holding an executable `nix`, owned by root or the invoking user,
   not group/world-writable) and appended once to `GITHUB_PATH`, so later steps
   inherit it.
4. Without `GITHUB_PATH` (ordinary local invocation) only step 1–2 happen — the
   local behaviour is preserved.
5. Missing nix → exit 1; untrusted directory or unwritable path file → exit 2;
   the bootstrap fails closed with `CQ06_BOOTSTRAP_REFUSED`.
6. The bootstrap logs the bound directory as `CQ06_BOOTSTRAP_NIX_BIN_DIR=…`.

The admitted wrapper is unchanged in its refusal semantics: with
`CQ06_PINNED_DEVSHELL=1` and no discoverable `nix` it still exits 1 with
`CQ06_ADMITTED_ENV_REFUSED: pinned devShell marker set but nix is unavailable`;
it gained only the shared flake reference.

Evidence class for F2: **source-derived + fixture-executed** (B02). There was no
hosted observation of F2 because F1 aborted the job before the wrapper step.

## Additional bounded correction (same file, observed locally)

Running the bootstrap entrypoint locally (B03) produced
`bash: line 1: %s: command not found` ×3 and a `CQ06_BOOTSTRAP_SUMMARY` holding
the devShell hook text instead of the pinned identities, caused by over-escaped
nested quoting in the summary line. The line now uses a single-quoted inner
script plus `| tail -1`, and the summary is the machine-readable
`dafny|z3|node|dafny-path` line the hosted observation reads. This is a
diagnostic repair only — no semantics, pins or boundaries changed.

## Boundaries preserved

- Archive extraction (`git archive HEAD -- … | tar -x -C "$DISPOSABLE"`),
  isolated disposable build, `npm ci` + `bun install --frozen-lockfile`
  lock identity, the committed Elm external-package content commitment and the
  fail-closed preflight are unchanged.
- No second flake, no copied source into the disposable context, no pin change,
  no build at the canonical vendor path.
- No new credentials, permissions, workflow service or package distribution
  path. No activation coupling. No repository write from either entrypoint.
