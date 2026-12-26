# ACT-CLINEMM-IHA-01-B06-ACP-MCP-AUTHORITY-CONSERVATION-01

Bounded **B06 only** ACT. **Production delta: NONE.** Architecture delta: NONE.
Dedicated testbed: none. Live frontend qualification: NOT EXECUTED.
B11 / TWL / all other IHA rows: OUT_OF_SCOPE.

## Terminal disposition

**D1 — IHA01_B06_ACP_MCP_AUTHORITY_SOURCE_QUALIFIED** (B06 only).

The incumbent MCP authority is **not weakened by ACP-supplied MCP server
configuration**: ACP `newSession`/`loadSession` store `params.mcpServers` on
the session record, but there is **no downstream read** of that field anywhere
in the CLI; the config handed to `createCliCore`/`start` carries no MCP field.
The incumbent configured path (settings file `cline_mcp_settings.json` +
agent-plugin registrations) is the sole effective MCP source. The observed B06
behavior matches the incumbent authority and the locked ACP contract (via
non-effect), with executable proof, audit and correspondence all GREEN.

## W0 — custody

- Actual root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`.
- origin `git@github.com:s1onique/clinemm.git`, branch `main`.
- Entry HEAD `a53db0ffa52a6e301602b7fca482a66d254e5272`,
  tree `94fe6ccce394245150427075c6d8e59fe66a1457`.
- Working tree clean (`git status --porcelain` empty), no stashes, no
  worktrees, no active git operations.
- Predecessor IHA-00 report:
  `docs/acts/ACT-CLINEMM-IHA-00-ACP-AND-IDE-INDEPENDENT-HARNESS-ARCHITECTURAL-RECON-01/recon-report.md`,
  13,942 bytes, SHA-256
  `9d17928c5b6b4e4546c64538ed89abb1918dbe687d87ae22f3e7592e415839b1` — matches
  reported identity exactly; preserved unchanged (tracked, committed at
  `d1e8e0206 "docs(iha): preserve IHA-00 architectural recon evidence"`). No
  exemption needed.
- Intervening commits `7a9c295f..HEAD`: `54bf03ed8`, `7f8964acc`,
  `d1e8e0206`, `32b9bdfd0`, `290e87465`, `797e68ce3`, `a53db0ffa` — none
  touch `apps/cli/src/acp/acpAgent.ts` or the MCP authority.

## W1 — production seam (frozen)

### ACP ingress (`apps/cli/src/acp/acpAgent.ts`)

- `SessionState.mcpServers: NewSessionRequest["mcpServers"]` (L79, type only).
- `newSession` stores `params.mcpServers` (L209).
- `loadSession` stores `params.mcpServers` for a fresh session (L276).
- **Exactly 3 occurrences of `mcpServers` in the file (79/209/276) — no read.**
- `buildConfig()` (L764-815) returns a `Config` with no MCP field;
  `apps/cli/src/utils/types.ts` has zero `mcp/Mcp/MCP` matches (grep exit 1).
- `ensureSessionManager` (L692-762) passes only
  `{toolPolicies, cwd, workspaceRoot}` to `createCliCore` and the same
  `Config` to `sessionManager.start`.

### Locked protocol subject

`@agentclientprotocol/sdk` locked to **0.16.1** (`bun.lock` L875,
`apps/cli/package.json:71`). `dist/schema/types.gen.d.ts`:
`NewSessionRequest.mcpServers: Array<McpServer>` (L1270),
`LoadSessionRequest.mcpServers` (L1498),
`McpServer = (McpServerHttp & {type:"http"}) | (McpServerSse & {type:"sse"}) | McpServerStdio`
(L1342-1346). The stdio variant has **no `type` field** (command/args/env/name).

### Incumbent MCP authority (reference, not target)

`sdk/packages/core/src/extensions/mcp/config-loader.ts` loads
`cline_mcp_settings.json` via `mcpSettingsSchema` (stdio/sse/streamableHttp,
nested or legacy shape), resolves via `resolveMcpServerRegistrations`.
`sdk/packages/core/src/runtime/orchestration/runtime-builder.ts`
`loadConfiguredMcpTools` (L230-360) builds `InMemoryMcpManager`, registers
settings + agent-plugin servers (agent-plugin name collision skipped, L283-289),
creates `createMcpTools` per enabled server, routes `callTool -> manager.callTool`.

### Disposition classification (per ACP input variant)

| ACP input variant | disposition | receiver |
|---|---|---|
| `stdio` (McpServerStdio) | STORED-THEN-IGNORED | none (no downstream read) |
| `http` (McpServerHttp) | STORED-THEN-IGNORED | none |
| `sse` (McpServerSse) | STORED-THEN-IGNORED | none |
| duplicate names | STORED-THEN-IGNORED | none |
| same-name-as-configured | STORED-THEN-IGNORED (Settings wins) | configured server only |

No ACP-supplied server is CONSUMED, FORWARDED or REJECTED at runtime; it is
stored on the session record and never admitted. This is the version-specific
non-effect (0.16.1 does not require the agent to connect ACP `mcpServers`).

## W2 — executable baseline / witness (GREEN 3/3)

Harness gap note (pre-existing, unrelated): the base `apps/cli/vitest.config.ts`
lacks the `zod` pre-bundle that `sdk/packages/core` and `apps/vscode` carry, so
`src/acp/reasoning.test.ts` fails identically on the base config
(`TypeError: undefined is not an object (evaluating 'z.enum')`). The B06
witness uses a bounded ACT-scoped config `apps/cli/vitest.config.iha01b06.ts`
that adds the same pre-bundle; this is a witness harness, not a production
change and not a fix of the base config.

Witness: `apps/cli/src/acp/iha01b06.acp-mcp-authority.witness.test.ts` drives
**real** `AcpAgent.buildConfig` and **real** `@cline/core`
`resolveMcpServerRegistrations` with inert fixtures (`/bin/false`, loopback
URLs never dialled):

1. B06-02/05 — ACP-supplied `mcpServers` never enters the config handed to
   `createCliCore`/`start`: byte-identical config with/without ACP input, no
   `mcpServers` key, no ACP names.
2. B06-01/03 — settings file is the ONLY effective MCP source (`["cfg-server"]`
   registered; no ACP-only name effective).

Command: `bun x vitest run --root apps/cli --config vitest.config.iha01b06.ts`
→ 2 files, 3 tests passed.

## W3 — Dafny qualification and audit (GREEN)

Subject: `tools/formal-verification/verification/iha01b06.acp-mcp-authority-conservation.dfy`
→ `dafny verify` = 15 verified, 0 errors; `dafny audit` = 0 findings. Model
covers provenance (Settings/AgentPlugin/AcpClient), effective identity/ownership,
session ownership, effect boundary (connected/advertised) and dispatch guard.
Proves B06-01..05 lemmas plus non-vacuity constructive witnesses. No
`assume`/`axiom`/`verify false`/extern escape hatches; no new load-bearing
assumptions.

Harness: `tools/formal-verification/verification/iha01b06.harness.dfy`
→ 1 verified, 0 errors; audit 0 findings. Emits model-derived rows (no literal
expected values) by executing the verified model functions.

## W4 — executable correspondence (GREEN 90/90)

Observed producer: `apps/cli/src/acp/iha01b06.correspondence.observe.test.ts`
drives the same 9 fixtures through the real `AcpAgent.buildConfig` and real
`resolveMcpServerRegistrations`, emitting observed rows with a structural
`acpLeak` check (config carries no `/mcp/i` key).

Comparator: `tools/formal-verification/verification/iha01b06.strict-correspondence.ts`
compares the model-derived oracle rows (from executing the verified Dafny
harness) against observed rows. Fail-closed: frozen roster, duplicate model
id/field rejection, duplicate observed JSON key rejection (real tokenizer),
missing field/row = failure.

Result: `compared=90, passed=90, problems=0, mismatches=0` → GREEN.

Negative control: `negative-control-mutated-observed.json` flips C01
`eff_x -> true`; comparator rejects `passed=89, mismatches=1`, exit 1. Preserved
without weakening the normal gate.

## W5 — gates

- Witness + observed producer: `bun x vitest run --root apps/cli --config
  vitest.config.iha01b06.ts` → 3 passed.
- Dafny verify: 15 + 1 verified, 0 errors.
- Dafny audit: 0 findings on both subjects.
- Typecheck (`apps/cli`): 2 PRE-EXISTING errors remain
  (`src/acp/acpAgent.ts:788`, `src/main.ts:1082` — `ActiveCliReasoningEffort`),
  unrelated to B06 and present on untouched files; new test files typecheck
  clean.

## Evidence

See `evidence/` and `SHA256SUMS`. Evidence is stored in the repository ACT
convention (`docs/acts/<ACT-ID>/`), not the session evidence directory.

