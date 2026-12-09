# ClineMM Repository Operations — Reference

Operational detail for working in this repository. Everything here is
**elaboration**: it refines methods the always-loaded contract already
requires, and it never relaxes a protected invariant.

The always-loaded contract (repository `AGENTS.md` and `.clinerules/`) owns
protected invariants and the engineering methodology. This reference owns the
*how* of running builds, tests, and dev hosts, and the recurring
implementation patterns that are easy to get wrong.

## Miscellaneous conventions

- The whole repo (including `apps/vscode`) uses **bun** for package management
  and task running. Emit `bun run X` / `bun install` / `bunx <bin>` /
  `bun file.ts`, never npm/npx. Node remains the *runtime* (VS Code's
  extension host and the standalone cline-core are Node), so Node-runtime
  tokens are legitimate and must not be "fixed" to bun — see
  `clinemm-extension-platform/references/bun-and-node.md` for the keep-list
  vs rewrite-list.
- Avoid provider-specific string matching / hardcoded provider branches when
  fixing provider/config plumbing. Prefer provider metadata, shared
  catalog/defaults, explicit protocol/client capabilities, or centralized
  normalization utilities that apply by data shape rather than
  `providerId === "..."`. If a provider exception seems necessary, stop and
  explain why instead of adding ad-hoc string matching.
- This is a VS Code extension — check `package.json` for available scripts
  before trying to verify builds (e.g. `bun run compile`, not `bun run build`).
- When reading configuration files that users may edit, use
  `readFileStrippingUtf8Bom`, `readFileSyncStrippingUtf8Bom`, or
  `stripUtf8Bom` from `@cline/shared/node`. DON'T strip byte order marks of
  user files handled by tools/passed to models.
- When creating PRs, contributors should not create changelog-entry files.
  Maintainers handle release versioning and changelog curation during the
  release process.
- When adding new feature flags, see this PR as a reference
  https://github.com/cline/cline/pull/7566


Several directories contain build output or generated code that produces
noisy or unusable results with `search_files` / `grep`:

| Directory | What it is | Why it's a problem |
|-----------|-----------|-------------------|
| `out/` | esbuild bundle output | Mirrors `src/` structure as minified JS — every search gets duplicate hits on single-line files |
| `dist/` | Packaged extension | Entire extension bundled into one minified `extension.js` (~1 long line) |
| `dist-standalone/` | Standalone build output | Same minification issue |
| `src/generated/` | Generated protobuf code | Auto-generated from `proto/`; not the source of truth |
| `src/shared/proto/` | Generated proto type defs | Auto-generated from `proto/`; not the source of truth |
| `node_modules/` | Dependencies | Huge, not project source |

### How to skip build output

**`search_files`** — Point at `src/` (not the project root) and use `file_pattern`:
```
search_files(path="src/core", regex="myFunction", file_pattern="*.ts")
```
The `file_pattern` parameter is the most effective filter — e.g. `"*.ts"`,
`"*.tsx"`, `"*.proto"`.

**`grep` directly** — Exclude build dirs and restrict to source extensions:
```bash
grep -rn "myFunction" src/ --include="*.ts" --exclude-dir={out,dist,node_modules,generated}
```

### When you must search minified files

Sometimes you need to verify what got bundled (e.g., checking if a change
made it into the build). Minified files are typically one long line, so
normal `grep` shows the entire file as context. Use these approaches:

- **`grep -oP`** to extract just the match with limited surrounding context:
  ```bash
  grep -oP '.{0,40}myFunction.{0,40}' dist/extension.js
  ```
- **`read_file`** on files in `out/src/` — these have source maps and are
  more readable than `dist/extension.js` (which is the fully bundled output).
- **Source maps** — `out/src/*.js.map` and `dist/extension.js.map` can be
  used to trace minified output back to original source locations.


The extension and webview communicate via gRPC-like protocol over VS Code message passing.

**Proto files live in `proto/`** (e.g., `proto/cline/task.proto`, `proto/cline/ui.proto`)
- Each feature domain has its own `.proto` file
- For simple data, use shared types in `proto/cline/common.proto` (`StringRequest`, `Empty`, `Int64Request`)
- For complex data, define custom messages in the feature's `.proto` file
- Naming: Services `PascalCaseService`, RPCs `camelCase`, Messages `PascalCase`
- For streaming responses, use `stream` keyword (see `subscribeToAuthCallback` in `account.proto`)

**Run `bun run protos`** after any proto changes—generates types in:
- `src/shared/proto/` - Shared type definitions
- `src/generated/grpc-js/` - Service implementations
- `src/generated/nice-grpc/` - Promise-based clients
- `src/generated/hosts/` - Generated handlers

**Adding new enum values** (like a new `ClineSay` type) requires updating conversion mappings in `src/shared/proto-conversions/cline-message.ts`

**Adding new RPC methods** requires:
- Handler in `src/core/controller/<domain>/`
- Call from webview via generated client: `UiServiceClient.scrollToSettings(StringRequest.create({ value: "browser" }))`

**Example—the `explain-changes` feature touched:**
- `proto/cline/task.proto` - Added `ExplainChangesRequest` message and `explainChanges` RPC
- `proto/cline/ui.proto` - Added `GENERATE_EXPLANATION = 29` to `ClineSay` enum
- `src/shared/ExtensionMessage.ts` - Added `ClineSayGenerateExplanation` type
- `src/shared/proto-conversions/cline-message.ts` - Added mapping for new say type
- `src/core/controller/task/explainChanges.ts` - Handler implementation
- `webview-ui/src/components/chat/ChatRow.tsx` - UI rendering


Adding a new key to global state requires updates in multiple places. Missing any step causes silent failures.

Required steps:
1. Type definition in `src/shared/storage/state-keys.ts` - Add to `GlobalState` or `Settings` interface
2. Add any default value or transform in `src/shared/storage/state-keys.ts` if the key needs one
3. Read and write the value through `StateManager` (`setGlobalState()` / `getGlobalStateKey()`) after initialization

Persistent state is file-backed through `StateManager`; do not add new runtime reads or writes against VS Code `ExtensionContext` storage. That storage is only a legacy migration source.

Settings plumbing gotcha: if a key is user-toggleable from settings, wire both controller update paths:
- `src/core/controller/state/updateSettings.ts` for webview `updateSetting(...)`
- `src/core/controller/state/updateSettingsCli.ts` for CLI/ACP settings updates
Missing one path causes a toggle to appear to change in one surface while the backend state stays unchanged.

Webview toggle gotcha: settings changes must also round-trip back in state payloads.
- Add the field to `UpdateSettingsRequest` in `proto/cline/state.proto` (for webview update requests), then run `bun run protos`
- Include the key in `Controller.getStateToPostToWebview()` (`src/core/controller/index.ts`)
- Ensure `ExtensionState` and webview defaults include the key (`src/shared/ExtensionMessage.ts`, `webview-ui/src/context/ExtensionStateContext.tsx`)
If this round-trip wiring is missing, the backend value can update but the toggle in webview appears stuck or reverts.


StateManager uses an in-memory cache populated during `StateManager.initialize()` from file-backed storage. For most state, use `controller.stateManager.setGlobalState()`/`getGlobalStateKey()`.

Exception: host migration code may read legacy VS Code storage before file-backed storage is initialized.

Example pattern:
```typescript
// Writing (normal pattern)
controller.stateManager.setGlobalState("myKey", value)

// Reading after initialization
const value = controller.stateManager.getGlobalStateKey("myKey")
```

Use `context.globalState` only in VS Code migration code that copies legacy ExtensionContext values into the shared file-backed stores.


When a ChatRow displays a loading/in-progress state (spinner), you must handle what happens when the task is cancelled. This is non-obvious because cancellation doesn't update the message content—you have to infer it from context.

**The pattern:**
1. A message has a `status` field (e.g., `"generating"`, `"complete"`, `"error"`) stored in `message.text` as JSON
2. When cancelled mid-operation, the status stays `"generating"` forever—no one updates it
3. To detect cancellation, check TWO conditions:
   - `!isLast` — if this message is no longer the last message, something else happened after it (interrupted)
   - `lastModifiedMessage?.ask === "resume_task" || "resume_completed_task"` — task was just cancelled and is waiting to resume

**Example from `generate_explanation`:**
```tsx
const wasCancelled =
    explanationInfo.status === "generating" &&
    (!isLast ||
        lastModifiedMessage?.ask === "resume_task" ||
        lastModifiedMessage?.ask === "resume_completed_task")
const isGenerating = explanationInfo.status === "generating" && !wasCancelled
```

**Why both checks?**
- `!isLast` catches: cancelled → resumed → did other stuff → this old message is stale
- `lastModifiedMessage?.ask === "resume_task"` catches: just cancelled, hasn't resumed yet, this message is still technically "last"

**See also:** `BrowserSessionRow.tsx` uses similar pattern with `isLastApiReqInterrupted` and `isLastMessageResume`.

**Backend side:** When streaming is cancelled, clean up properly (close tabs, clear comments, etc.) by checking `taskState.abort` after the streaming function returns.


The debug harness (`apps/vscode/src/dev/debug-harness/server.ts`) launches a child
VSCode via Playwright's `_electron.launch({ env: { ...process.env, ... } })`. If you
run the harness from a process that was itself spawned by VSCode (e.g. the Cline
extension host, an integrated terminal, or an agent running inside VSCode), the
parent's VSCode/Electron env vars leak into the child and break the launch.

The fatal one is **`ELECTRON_RUN_AS_NODE=1`**: it makes the child VSCode binary run
as plain Node, so it rejects every VSCode CLI flag. Symptom:

```
.../Visual Studio Code.app/Contents/MacOS/Code: bad option: --extensionDevelopmentPath=...
Error: Process failed to launch!   (Playwright _electron.launch)
```

This is NOT the macOS Playwright flakiness mentioned in the harness README — it's
env inheritance. Fix: strip the inherited vars before starting the harness:

```bash
env -u ELECTRON_RUN_AS_NODE -u ELECTRON_NO_ATTACH_CONSOLE \
    -u VSCODE_CLI -u VSCODE_CODE_CACHE_PATH -u VSCODE_CRASH_REPORTER_PROCESS_TYPE \
    -u VSCODE_CWD -u VSCODE_ESM_ENTRYPOINT -u VSCODE_HANDLES_UNCAUGHT_ERRORS \
    -u VSCODE_IPC_HOOK -u VSCODE_NLS_CONFIG -u VSCODE_PID -u VSCODE_L10N_BUNDLE_LOCATION \
    bun src/dev/debug-harness/server.ts --auto-launch --skip-build
```

Check your own env with `env | grep -iE 'electron|vscode_'` first; `ELECTRON_RUN_AS_NODE=1`
present means you must scrub before launching.

Other harness notes confirmed in practice:
- The extension host is **ESM** (`VSCODE_ESM_ENTRYPOINT`), so `ext.evaluate` has no
  `require` and module-internal functions aren't reachable as globals. To inspect
  internal builders (e.g. `buildBedrockProviderConfig`), set a breakpoint with
  `ext.set_breakpoint` and read locals via `ext.evaluate` with the paused `callFrameId`
  — don't try to `require()` the bundle.
- `web.evaluate` wraps the expression as a single returned expression; multi-statement
  snippets must be an IIFE `(() => { ...; return x; })()`, otherwise you get
  `SyntaxError: Unexpected token ';'`.
- Webview settings inputs are `vscode-text-field` web components with debounced React
  onChange. Setting `.value` + dispatching events via `web.evaluate` is unreliable for
  some fields; focus the inner shadow `input` then use real keystrokes (`ui.type` +
  `ui.press Tab`, or click the dropdown option) to make the value persist.


When rewriting an expression-based initialization (e.g. `const x = a ?? (tmp = await create())`)
into statement form to satisfy a lint rule (Biome's `noAssignInExpressions` is the usual trigger),
explicitly preserve **every** variable the expression form provided:

- the lhs's declaration + initialization,
- any rhs side-effect variables (e.g. `tmp` / `tempHost`) and their ownership/cleanup,
- type narrowing that the expression form produced for downstream uses.

Then run the focused typecheck immediately after the refactor:

```bash
cd apps/vscode && bun run check-types
```

**Failure mode this prevents:**

```
expression refactor
→ syntax/lint becomes cleaner
→ a declaration (or ownership edge) accidentally disappears
→ latent compile failure, often far from the edit site
```

**Concrete example:** turning

```ts
let tempHost: VscodeSessionHost | undefined
const sessionHost =
    activeSession?.sdkHost ??
    (tempHost = await VscodeSessionHost.create({ mcpHub: this.mcpHub }))
try { /* use sessionHost */ } finally { await tempHost?.dispose(...) }
```

into a naive `if/else` block drops the `let sessionHost` declaration and TypeScript
then reports `Cannot find name 'sessionHost'` at every use site. The correct
expansion is:

```ts
let tempHost: VscodeSessionHost | undefined
let sessionHost = activeSession?.sdkHost
if (!sessionHost) {
    tempHost = await VscodeSessionHost.create({ mcpHub: this.mcpHub })
    sessionHost = tempHost
}
try { /* use sessionHost */ } finally { await tempHost?.dispose(...) }
```

— the same variables, the same ownership: `tempHost` is only assigned in the
branch that actually creates the host, so `finally { tempHost?.dispose(...) }`
still disposes exactly that host (and never the live `activeSession.sdkHost`).


`@vscode/vsce package --out <path>` resolves `--out` relative to the extension's
package directory, then tries to `stat` the output file **before** writing it.
If the directory doesn't exist, packaging fails with a confusing
`ENOENT: no such file or directory, open '.../dist/...vsix'` even though
`vscode:prepublish` (typecheck + lint + webview build + esbuild) all succeeded.

`dist/` is already in `.gitignore` so this is not a `git status` problem — it's
a missing-directory problem. Always run:

```bash
mkdir -p "$ROOT/dist"
```

before invoking `vsce package --out ...vsix` against a fresh checkout or after
cleaning the build directory. The same applies to any path that includes the
output filename passed via `--out`.


### Cline CLI
- Run from source: `bun run cli` (interactive: `bun run cli -i`; one-shot: append a prompt). This resolves to `apps/cli` and **auto-spawns the `@cline/cline-hub` daemon** — you do not start the hub separately.
- Inspect local health with `bun run cli doctor`; `bun run cli version` prints the version.
- An actual agent turn requires an **LLM provider credential**. With no credentials the default `cline` provider fails fast with an `Unauthorized` error and the interactive TUI shows a provider sign-in screen. Configure via `cline auth` or provider env vars (e.g. `ANTHROPIC_API_KEY`, `CLINE_API_KEY`, `OPENROUTER_API_KEY`); see `apps/cli/README.md`.

### Baseline isolation — comparing against a baseline commit

**Invariant.** Compare baseline and subject behaviour using isolated worktrees
or equivalent isolated checkouts bound to exact source identities. **Never use
protected stashes or the incumbent working tree as temporary baseline
machinery.** Historical stash contents do not supersede newer committed work.

This is a permanent repository-operation rule. A stash-based baseline is the
mechanism that reintroduced historical versions of tracked files during the
ESFP-02 incident: restoring a conflicting stash over the incumbent checkout
reverted already-committed functionality and regressed protected invariants.
The incumbent working tree is the *subject* of the comparison, so using it as
the *baseline* machinery destroys the very thing being measured.

#### Procedure

1. **Discover the correct baseline commit.** Never assume `HEAD^` is the
   intended baseline — `HEAD^` is frequently an unrelated recent commit, and
   the intended baseline may be older, on another branch, or an explicitly
   recorded historical anchor. Look for the baseline named by the task, the
   incident, or the acceptance criteria; confirm it with `git log` and
   `git cat-file -t <sha>` before use. If no baseline can be identified with
   confidence, stop and report `NOT_EXECUTED` rather than substituting one.
2. **Record the baseline and subject commit identities** before running
   anything, e.g. `git rev-parse <baseline>` and `git rev-parse HEAD`. These
   exact SHAs are the evidence that the two runs actually compared different
   sources.
3. **Create an isolated detached worktree at the baseline commit:**

   ```bash
   git worktree add --detach "$TMPDIR/fbi-baseline-<short-sha>" <baseline-sha>
   ```

   Use a path **outside** the incumbent checkout (a temp dir or a sibling
   path), and never reuse a worktree that already exists for another purpose.
4. **Prepare dependencies, generated files and build artifacts within the
   appropriate checkout.** Each side prepares its own tree: `bun install`
   inside the baseline worktree, `bun run build:sdk` inside whichever checkout
   needs SDK `dist/`, `bun run protos` inside the checkout whose protos changed,
   and so on. Never point a build at the other checkout's artifacts and never
   write into shared mutable build output that both sides consume.
5. **Execute equivalent verification commands against baseline and subject.**
   The *same* command, with the *same* arguments, must run in both checkouts —
   otherwise the comparison measures the command, not the source.
6. **Attribute failures using actual observed results.** A failure observed at
   the baseline is pre-existing; a failure observed only at the subject is
   introduced by the subject. Record what each run actually printed. Never
   infer a baseline result, and never "fix" the baseline checkout to make it
   agree with the subject.
7. **Remove only the worktree created for the comparison**, after checking it
   for unexpected changes:

   ```bash
   git -C "$TMPDIR/fbi-baseline-<short-sha>" status --short   # must be clean
   git worktree remove "$TMPDIR/fbi-baseline-<short-sha>"
   ```

   If the baseline worktree is dirty, inspect the diff before removing it —
   that dirt may be a real finding. Never remove a worktree you did not
   create, and never run `git worktree prune` or a broad cleanup that could
   take out another owner's worktree.
8. **Verify incumbent HEAD, index, working-tree state and protected stash
   identities are unchanged by the baseline verification.** Re-read them and
   compare against the values recorded at entry:

   ```bash
   git rev-parse HEAD
   git status --porcelain=v1
   git diff --cached --stat
   git stash list --format='%gd|%H|%gs'
   ```

   The stash list must match entry **exactly** — same entries, same order,
   same commit identities. Any difference is a baseline-verification defect,
   not a cleanup task.

#### Boundaries of a detached worktree

A detached worktree isolates **checkout state** only. It does **not** isolate:

- shared refs (branches, tags, and other worktrees' refs),
- the stash stack,
- repository-wide configuration (`git config`, hooks),
- shared mutable build artifacts, caches, or external resources
  (package registries, network services, `node_modules` shared by path).

Do not modify shared refs, the stash stack, repository-wide configuration or
shared mutable build artifacts as part of baseline execution. If a command
needs to write to any of those, run it in a way that does not mutate them
(a per-checkout config, an isolated cache directory), or do not run it.

#### When worktrees are unavailable

If worktree creation is unavailable or unauthorized, use an **equivalent
isolated checkout** — a separate clone at the baseline commit, or a detached
checkout in its own directory. If **no** safe equivalent exists, report the
baseline verification as `NOT_EXECUTED` and say why.

**Do not fall back to stashing the incumbent checkout.** There is no safe
stash-based fallback: `stash push`/`stash pop` on the incumbent checkout
mutates the very tree under measurement, and a conflicting stash restoration
reinstates historical file versions over newer committed work.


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

### Desktop app (`apps/examples/desktop-app`, package `@cline/code`)
A Tauri v2 (Rust) shell + Next.js webview + a Bun "sidecar" backend. Rust and the Tauri Linux system libs are pre-installed and persisted.
- **Headless (no Rust/window):** run the backend and UI separately — `bun run dev:sidecar` (Bun backend on `127.0.0.1:3126`, serves `ws://.../transport`) and `bun run dev:web` (Next.js UI on `http://localhost:3125`).
- **Native window:** `bun run dev` (`tauri dev`) — its `beforeDevCommand` builds the sidecar binary and starts `dev:web` (`:3125`), then Rust `main.rs` spawns the sidecar; so free ports `3125`/`3126` first. Launch with `DISPLAY=:1` to see the window. A `libEGL: DRI3 error` warning is benign (software rendering) — the WebKitGTK window still renders.
- **Rust version caveat:** the crate graph needs Cargo's `edition2024` feature, so **Rust ≥1.85** is required (the VM's base 1.83 fails with "feature `edition2024` is required"). The toolchain here was updated via `rustup default stable` (currently 1.97). First `cargo` build downloads/compiles the full Tauri crate graph (a few minutes); subsequent builds are cached.
- **System libs (already installed):** `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libxdo-dev`, `libssl-dev`, `build-essential`.
- **Test/typecheck:** `bun run typecheck`, `bun run test:chat-ui` (Vitest). Both trigger `build:ui` first.
