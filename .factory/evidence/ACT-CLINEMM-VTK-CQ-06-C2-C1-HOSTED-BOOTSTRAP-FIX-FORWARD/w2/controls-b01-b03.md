# W2 — focused executable GREEN

Subject: `97541f97123156e4bdc999e1900f7c3beaa5f5dc` /
tree `e630cbb81f101f636d118726e398663f26b63f15` (`main`, clean tracked state).

Evidence classes are named explicitly: **executable fixture**, **executable
local pinned flake**, **executable bootstrap entrypoint**, **source contract**,
**hosted observation (absent here)**.

## B01 — CWD-independent flake reference — PASS

Controls (`w2/test-ci-runner-bootstrap.log`, tests 1 and 2):

1. *Source seam, executable*: `ci_devshell_path_ref "$REPO_ROOT"` returns
   `path:<canonical-root>/tools/formal-verification` from the repository root
   AND from an unrelated temporary CWD; it never returns `path:./…`; the
   committed `flake.nix` + `flake.lock` exist at the referenced location.
2. *Refusals, executable*: a root containing whitespace → exit 2, empty stdout;
   a root without the committed flake/lock → nonzero; a relative root → nonzero.
3. *Real pinned flake, executable* (`nix develop`, local nix 2.34.8): from a
   `git archive HEAD -- <elm paths>` disposable extraction the corrected
   reference selected the pinned devShell and reported `dafny 4.11.0`
   (`GATE_PINNED_DAFNY_VERSION`) and `node v22.22.3`
   (`GATE_PINNED_NODE_MAJOR`); the same reference was valid from the repository
   root (one flake, one lock).
4. *RED discriminator kept as a control*: from the same disposable extraction
   the retired `nix develop path:./tools/formal-verification` fails and its
   stderr names `<disposable>/tools/formal-verification` — the hosted RED
   mechanism reproduced locally before the repair.

**Space-containing path — INFEASIBLE (condition class), demonstrated.**
`w2/b01-space-path-observation.log`: nix `path:` is a URL-like flake reference;
`nix develop "path:/…/space dir/formal-verification"` fails with
`getting status of "<cwd>/path:/…/space dir/formal-verification"` (nix abandons
the scheme and resolves the remainder relative to the CWD). The shell quoting is
space-safe — the complete spaced path reached nix intact in the error text. The
production seam therefore REFUSES a whitespace root (exit 2) instead of
retargeting another directory; a bare (scheme-less) path was measured as a
DIFFERENT resolution type (`git+file://…`, different store path) and is
deliberately NOT used.

## B02 — separate CI steps — PASS

Controls (`w2/test-ci-runner-bootstrap.log`, tests 3 and 4), fixture nix
available only through the discovered distribution directory, PATH without any
system nix:

1. `ci_bind_nix_path` (the production handoff) returns `rc=0`, reports
   `CI_NIX_BIN_DIR=<fixture distribution dir>` and writes exactly that one line
   to the fixture `GITHUB_PATH`.
2. A FRESH shell with `PATH="$(cat GITHUB_PATH):/usr/bin:/bin"` resolves
   `command -v nix` to `<fixture dir>/nix`.
3. The ACTUAL `ci-admitted-command.sh` executed in a fresh shell with
   `CQ06_PINNED_DEVSHELL=1` invoked the recorded fixture nix as
   `<fixture dir>/nix develop path:<canonical root>/tools/formal-verification --command echo admitted`
   — the wrapper selects the handed-off Nix executable and the canonical flake.
4. Missing Nix: a fresh shell without the handoff running the admitted wrapper
   exits 1 with `CQ06_ADMITTED_ENV_REFUSED: pinned devShell marker set but nix
   is unavailable` (fail closed, no downgrade).
5. Untrusted directory: a world-writable distribution directory → `rc=2` and
   nothing written to `GITHUB_PATH`. No nix at all → `rc=1`, nothing written.
6. Local invocation (`GITHUB_PATH` absent): `rc=0`, the directory is bound into
   the current shell only (`command -v nix` → `<fixture dir>/nix`).

## B03 — complete bootstrap entrypoint — PASS (local admitted setting)

`w2/b03-bootstrap-and-probe.log`, `w2/b03-bootstrap-local.env.txt`,
`w2/b03-admitted-wrapper-probe.json`.

Inputs recorded in the env file: HEAD/tree of the committed subject, the
ambient nix (`/run/current-system/sw/bin/nix`, Nix 2.34.8), a writable
`XDG_CACHE_HOME` and a copy of the operator's `ELM_HOME` (the default
`$HOME/.elm` is read-only inside this sandbox), and `bun 1.4.4` from the
operator's `~/.bun/bin` because `bun` is not on the sandbox PATH. The hosted job
gets `bun` from `oven-sh/setup-bun@v2` (`bun-version: "1.4.2"`) BEFORE the
bootstrap; the 1.4.2-vs-1.4.4 difference is a local-environment boundary, not a
substitution of the pinned verifier/solver toolchain (which the bootstrap checks
against the committed pins and the probe re-observes).

Observed phases, exit `BOOTSTRAP_EXIT=0`:

| Phase | Observation |
| --- | --- |
| nix discovery + durable binding | `CQ06_BOOTSTRAP_NIX_BIN_DIR=/nix/store/w93yk548…-system-path/bin` |
| pinned devShell identity check | passes against `GATE_PINNED_DAFNY_VERSION` / `GATE_PINNED_SOLVER_VERSION` / `GATE_PINNED_NODE_MAJOR` |
| `npm ci` (tools/formal-verification) | `added 215 packages` |
| `bun install --frozen-lockfile` | exit 0 |
| disposable Elm warm-up (the hosted RED phase) | `( cd "$DISPOSABLE" && nix develop "$DEVSHELL_PATH" … build-elm.sh )` compiled `Main.elm` → `vendor/task-work-ledger.js`; no `%s: command not found`, no missing-path error |
| summary | `CQ06_BOOTSTRAP_SUMMARY=4.11.0\|Z3 version 4.16.0 - 64 bit\|v22.22.3\|/nix/store/…-Dafny-4.11.0/bin/dafny` |
| Elm + lock identities | `CQ06_BOOTSTRAP_ELM=0.19.2\|3e65ac3e…`, `CQ06_BOOTSTRAP_FLAKE_LOCK_SHA256=28f6276b…` |
| terminal marker | `CQ06_BOOTSTRAP_OK=1` |

Canonical outputs were preserved: `git status --short` after the run shows only
the untracked evidence root (no tracked modification, no lockfile change).

**Boundary not exercised locally (deliberately delimited):** the fresh-tool
installation branch (`curl https://nixos.org/nix/install` + official installer)
was NOT executed — nix 2.34.8 was already present, so the hosted witness is what
establishes that branch and the full runner image identity.

## B03 — admitted wrapper + canonical probe in a SEPARATE process — PASS

Command (fresh process): `CQ06_PINNED_DEVSHELL=1 bash
tools/formal-verification/status/ci-admitted-command.sh bun
tools/formal-verification/status/ci-runner-admission.ts --out …`, exit 0.

`w2/b03-admitted-wrapper-probe.json` (`cq06c2-runner-admission-v1`,
`readOnly: true`):

- `subject.head=97541f97123156e4bdc999e1900f7c3beaa5f5dc`,
  `subject.tree=e630cbb81f101f636d118726e398663f26b63f15`
- `preflight.ok=true`, `selectedEnvironment=single-host-effective-toolchain`,
  `reasons=[]`
- effective toolchain: elm `0.19.2` sha256 `3e65ac3e…`, dafny `4.11.0`
  (`/nix/store/…-Dafny-4.11.0/bin/dafny`), solver `4.16.0`
  (`/nix/store/…-z3-4.16.0/bin/z3`), node `v22.22.3`, npm `10.9.8`
- `disposableCleanBuild.ok=true`, exit 0, artifact sha256 `79e2529c…`
  (256124 bytes), build-input digest `sha256:04bf014f…`
- `loaderCorrespondence.exit=0`, `admitted=true`, 10 kernel methods,
  `refusedTampered=true`, artifact sha256/size equal to the disposable build
- `canonicalConservation`: vendor and node_modules digests identical before/after
- `admitted: true`, `reasons: []`
- runner identity fields (`runnerOs`, `imageOs`, `github.*`) are `null` because
  this is the LOCAL host, not a GitHub runner — the probe is honest about that
  and this record is NOT a hosted admission.

## B04 — policy conservation — PASS

| Incumbent control | Result |
| --- | --- |
| `bun test tools/formal-verification/status/ci-runner-admission.test.ts` (4 controls) | 4 pass / 0 fail |
| `bun test tools/formal-verification/status/ci-unattended-qualification.test.ts` (7 controls) | 7 pass / 0 fail |
| `bun test tools/formal-verification/status/ci-runner-bootstrap.test.ts` (new) | 5 pass / 0 fail |

Unchanged: the accepted index/receipts, proof model and registration, the exact
`vtk10.elm-obligation-eligibility` required scope, the CQ-04 gate policy, the
workflow permissions (`contents: read`; only the publication job may write) and
all historical evidence roots. No changeset, no new credential, no new workflow
service, no package distribution path. `CQ06_UNATTENDED_ACTIVATION` remains
unset; activation stays disabled.

## Repository gates on the committed subject

- `bun test ./factory/scripts/repository-hygiene.test.ts` → 9 pass / 0 fail,
  exit 0 (`w2/gate-repository-hygiene.log`).
- `cd apps/vscode && bun run check-types` → exit 0
  (`w2/gate-extension-typecheck.log`).

These are agent-produced engineering receipts only. Both ledger child items
(`repository-hygiene`, `extension-typecheck`) are `executable_verification`
obligations that the HOST verifies; this ACT does not attest them.
