This is the **Cline** monorepo. Toolchain is **Bun 1.4.2** (package manager + task runner) with **Node >=22** as the runtime. Do not use npm/yarn/pnpm.

Don't add `.changeset/` files or other per-PR changelog entries; changesets aren't used here. Release notes are written into the relevant `CHANGELOG.md` at release time.

## Cloud Agent Instructions

### Cline CLI
- Run from source: `bun run cli` (interactive: `bun run cli -i`; one-shot: append a prompt). This resolves to `apps/cli` and **auto-spawns the `@cline/cline-hub` daemon** — you do not start the hub separately.
- Inspect local health with `bun run cli doctor`; `bun run cli version` prints the version.
- An actual agent turn requires an **LLM provider credential**. With no credentials the default `cline` provider fails fast with an `Unauthorized` error and the interactive TUI shows a provider sign-in screen. Configure via `cline auth` or provider env vars (e.g. `ANTHROPIC_API_KEY`, `CLINE_API_KEY`, `OPENROUTER_API_KEY`); see `apps/cli/README.md`.

### Build / Lint / test
- SDK packages (`@cline/shared|llms|agents|core|sdk`) resolve each other through compiled `dist/` (their `exports` point only at `dist/`, with no `development` source condition). You **must** run `bun run build:sdk` after changing SDK dependencies/source before running the CLI or SDK tests, otherwise imports fail with missing `@cline/*` / missing `dist/` errors. Running processes do **not** hot-reload SDK source changes — rebuild and restart.\
- Known cloud-env test artifact: `@cline/core` test `src/services/workspace/workspace-manifest.test.ts > readGitWorkspaceState > prefers origin and returns the current branch` fails because cloud VMs configure git `insteadOf` rules that rewrite GitHub remotes to `https://x-access-token:...@github.com/...`. This is an environment artifact, not a code bug.
- Some `@cline/cli` e2e assertions (`bun -F @cline/cli test:e2e`) may fail on exact tool-listing string formats; treat as pre-existing test drift, not an environment problem.

### GUI display
- A virtual X display is live at **`DISPLAY=:1`** (the same desktop used for screenshots). GUI apps (VS Code, the Tauri desktop window) launched with `DISPLAY=:1` render there and can be screenshotted — no need to start your own `xvfb`. Prefer starting long-running GUI/dev processes in a `tmux` session (see the tmux guidance) so they survive.

### VS Code extension (`apps/vscode`, package `claude-dev`)
Toolchain is pre-installed and persisted in the VM: generated gRPC/proto code, the bundled `ripgrep` binaries (`apps/vscode/bin/`), the built webview (`webview-ui/build`), the esbuild bundle (`dist/extension.js`), VS Code itself (`/usr/bin/code`), and the GUI system libraries its tests need.
- **Codegen prerequisite:** `bun run protos` (from `apps/vscode`) regenerates `src/generated/*` and the webview grpc client. The `dev`, `build:webview`, and `check-types` scripts already run it, so proto changes are picked up by those commands; run it manually only if you edit `.proto` files without a full build.
- **Build:** `bun run build:webview` (webview UI, ~15s) then `bun esbuild.mjs` (extension bundle). `bun run package` does the full production build.
- **Run it (dev host):** `DISPLAY=:1 code --no-sandbox --user-data-dir=/tmp/vscode-userdata --extensionDevelopmentPath=/workspace/apps/vscode <some-folder>`, then click the Cline icon in the Activity Bar to open the webview. (`--no-sandbox` is required in this container.)
- **Test:** `bun run test:unit` (bun-based, ~984 tests, no VS Code host needed). `bun run test:integration` (`@vscode/test-electron`, downloads a VS Code build, runs under the GUI libs) and `bun run test:e2e` (Playwright) exercise a real extension host — heavier, and the GUI libs for them are already installed.
- One-time deps (already installed, listed here in case they must be recreated): ripgrep via `bun run download-ripgrep`; VS Code test GUI libs per `CONTRIBUTING.md` (`libnss3`, `libatk*`, `libgbm1`, `xvfb`, etc.).

### Dogfood feature profile — permanent rule

**Every newly delivered runtime capability is enabled in the dogfood profile by default. Manual environment-variable activation must not be an ordinary dogfood prerequisite.**

- The dogfood feature profile is the **centralized, typed registry** in `apps/vscode/src/sdk/dogfood-feature-profile.ts` (`DOGFOOD_FEATURE_REGISTRY`). A newly delivered runtime capability **must be registered there at the moment it is introduced**, with its classification, its per-profile defaults and — when it is excluded — an explicit justification.
- The **production activation seam** is `apps/vscode/src/sdk/dogfood-feature-activation.ts` (`applyDogfoodFeatureActivationProfile`, called from `apps/vscode/src/extension.ts`). A capability's own production resolver must read its **effective** state from that seam, so an ordinary dogfood launch activates it with no environment variable of its own.
- Precedence is frozen: an **explicit operator override wins** over the profile default, in either profile. The profile only fills in the ABSENT case.
- Preserving a mechanism's **qualified operating mode** is mandatory: enabling a capability in dogfood makes it *reachable*, never *authoritative*. A behaviour-changing or authority-bearing mechanism is registered as `DOGFOOD_DEFAULT_ON_QUALIFIED` — it keeps its own decision, safety boundary and resource ceiling, and the unqualified default-on set stays exactly the observational, authority-free capabilities.
- **Exclusions are permitted, and must be justified.** A capability may stay out of the dogfood profile only when it is incompatible, unsafe, removed, or requires **separate operator authority** (e.g. the ledger's own execution enablement, or the model's semantic-attestation authority). Record the reason in the registry entry's `justification` field.
- **Recurrence guard:** `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` scans the production source for runtime capability switches and fails when one is neither enabled in dogfood nor carries an explicit, justified exclusion. Run it before landing a new runtime capability.

## Factory board durability

The legacy board is **retired from the active repository tree**. Git history is
the **cold historical archive**: `.factory/epic-board.md` and the 22 historical
`.factory/epics/*.md` documents no longer exist as working-tree files, and
their reintroduction is rejected by the historical recoverability gate.

- **Historical recovery goes through Git objects.** Use
  `git show <SOURCE_HEAD>:<path>` (SOURCE_HEAD =
  `e196d0e6243f40ebfd76d2cf0db7bda74e97d6d6`) or the ledger's historical index
  and its exact source references for targeted recovery. Do NOT restore the
  retired documents into the canonical checkout.
- **Ordinary engineering-state mutations go to the canonical ledger.** `leamas ledger close` records the terminal ACT verdict and conserves the engineering obligation. The legacy board's row-append discipline is retired entirely; the board is never rewritten and never regenerated.
- The historical documents remain **discoverable in Git history**; nothing was
  rewritten, and no historical ACT contract, historical evidence, FWMI
  migration package or canonical ledger record was deleted.
- Before claiming ACT closure, run `git status --short` and ensure no intended delta remains unstaged. The closure check is against the **canonical ledger** and the generated projection, not against a legacy board row.

## Factory ACT document path authority

ACT documents are supporting artifacts of the ledger, not a competing
work-management authority, and they live in exactly one repository location:

| Path | Role |
| --- | --- |
| `.factory/acts/` | **canonical** ACT documents |
| `.factory/evidence/` | execution evidence |
| `.factory/generated/` | generated ledger projections |
| `factory/acts/` | **forbidden** — rejected by `leamas ledger validate` |

`leamas ledger validate` rejects the forbidden path (`non_canonical_act_directory`)
whether it exists as a directory (even empty), a file or a symlink, and it
rejects ACTIVE ledger references (evidence, knowledge, ACT source refs and ACT
evidence locators) that target it. The invariant is repository-relative, so it
holds when the command runs from a subdirectory, and validation never mutates
the repository. Unrelated content under `factory/` remains legitimate, and
historical prose or archived records that mention the old path are preserved
verbatim.

Relocating an artifact is a **supported ledger mutation**, never a hand edit of
the canonical JSON records:

```bash
leamas ledger evidence repoint --id <EVIDENCE-ID> --relative-path <new-path> --expect-revision <rev>
leamas ledger knowledge repoint --id <KNOWLEDGE-ID> --relative-path <new-path> --expect-revision <rev>
```

## Factory Work Ledger (Leamas)

The Factory Work Ledger is installed under `.leamas/ledger/` and is **tracked durable
repository state**. It is operated with the `leamas` CLI (`leamas ledger …`).

**Authority mode: `LEDGER_AUTHORITATIVE`.** The ledger is the **sole mutable
engineering-state authority**. The legacy Markdown board (`.factory/epic-board.md`
plus `.factory/epics/*.md`) is the **cold historical archive in Git history**: the
working-tree documents are retired and are recovered from the frozen historical
commit on demand, never mutated. The canonical records, the generated projection
and the Git history are all preserved; nothing was rewritten.

- **Read/record with the ledger now.** Use `leamas ledger prime|list|show|next` to
  discover current work, and `checkpoint` / `evidence add` / `decision add` /
  `knowledge add` / `close` to record it. See the `factory-work-ledger` skill for the
  full workflow and the verified CLI contract.
- **Bootstrap safely.** Run `factory/scripts/fwl/ledger-bootstrap.sh`. It NEVER
  initializes a ledger, it fails closed on missing metadata / a missing qualified
  executable / pending recovery state / a validation failure, and it does not compare
  the live mutable ledger against the frozen installation manifest.
  **Never run `leamas ledger init` against a populated ledger** — it discards every
  canonical record (405 → 1) and still reports `ledger validation PASSED`.
- **Never hand-edit** files under `.leamas/ledger/`; use the CLI so revision counters
  and the optimistic-concurrency guards stay honest. Repair a rejected mutation with
  the native correction commands (`update --criterion`, `unlink`,
  `evidence withdraw`, `defer`, `supersede`, `reopen`, `archive`), never with a manual
  JSON edit. `update --criterion` **replaces** the criteria collection, so supply the
  complete intended collection.
- **Full historical Markdown ingestion is forbidden** as the ordinary bootstrap. The
  full ledger `prime` is ~5.7k estimated tokens against a 2.0k target and
  `--max-tokens` does not truncate — use the **scoped `--epic` projection**
  (137–1768 estimated tokens depending on the epic), not `--max-items` alone,
  and report any overflow rather than silently truncating.
- **`ready` and `next` are advisory projections, not execution grants.** Identify the
  canonical scoped work-item ID, check its revision, lifecycle, acceptance, explicit
  blockers and dependencies, discover relevant ACTs, and confirm explicit
  implementation authority before executing.
- **Imported claims are not acceptance.** Imported `source_*` fields record what the
  historical source said. Do not promote them, and do not rewrite an imported
  `source_fingerprint` or `source_refs`; record supplemental provenance with
  `decision add` / `knowledge add` instead.
- **The generated board is a read-only projection.** `.factory/generated/ledger-board.md`
  is generated by `factory/scripts/fwl/ledger-render-board.sh` and must never be
  hand-edited. `--check` is the drift gate. Regenerate it at semantic checkpoints
  and commit boundaries — not after every conversational turn.
- Installed ledger identity, qualification receipts and the reversible
  activation/rollback procedure live in `.factory/migration/FWL-INSTALL/`.
- **Canonical outstanding cutover obligation:**
  `EPIC-CLINEMM-FACTORY-INFRASTRUCTURE/FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2`.
  Its predecessor `FWL-AUTHORITATIVE-CUTOVER-APPROVAL` is superseded but remains
  discoverable with its criteria and evidence associations conserved.

### Desktop app (`apps/examples/desktop-app`, package `@cline/code`)
A Tauri v2 (Rust) shell + Next.js webview + a Bun "sidecar" backend. Rust and the Tauri Linux system libs are pre-installed and persisted.
- **Headless (no Rust/window):** run the backend and UI separately — `bun run dev:sidecar` (Bun backend on `127.0.0.1:3126`, serves `ws://.../transport`) and `bun run dev:web` (Next.js UI on `http://localhost:3125`).
- **Native window:** `bun run dev` (`tauri dev`) — its `beforeDevCommand` builds the sidecar binary and starts `dev:web` (`:3125`), then Rust `main.rs` spawns the sidecar; so free ports `3125`/`3126` first. Launch with `DISPLAY=:1` to see the window. A `libEGL: DRI3 error` warning is benign (software rendering) — the WebKitGTK window still renders.
- **Rust version caveat:** the crate graph needs Cargo's `edition2024` feature, so **Rust ≥1.85** is required (the VM's base 1.83 fails with "feature `edition2024` is required"). The toolchain here was updated via `rustup default stable` (currently 1.97). First `cargo` build downloads/compiles the full Tauri crate graph (a few minutes); subsequent builds are cached.
- **System libs (already installed):** `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libxdo-dev`, `libssl-dev`, `build-essential`.
- **Test/typecheck:** `bun run typecheck`, `bun run test:chat-ui` (Vitest). Both trigger `build:ui` first.
