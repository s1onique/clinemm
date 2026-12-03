# W0 — Repository authority and production reconnaissance

**ACT:** `ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01`
**Epic:** HEP-02
**Status:** COMPLETE (W0 acceptance satisfied)
**Method:** read-only discovery plus the additions this ACT is authorised to
make (the reusable host package and its evidence tree). No predecessor artefact
was modified.

## 1. Repository identity

```text
ENTRY_HEAD           = 0e1c6163f278eb116d939a80d0d20868ba43c443
ENTRY_TREE           = fee8ea14311479a545d7b4476a2f8100e13a4996
BRANCH               = main
WORKTREE             = /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-third
WORKTREES            = 1 (only this checkout)
STASHES              = 0
```

`git status --porcelain=v1` was empty at entry, so every difference observed
later in this ACT is attributable to this ACT's own writes.

## 2. Predecessor evidence conservation

Both predecessor trees were read, and the frozen manifest was verified:

```text
shasum -a 256 -c .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01/SHA256SUMS
  -> 11 of 11 artefacts OK, 0 mismatches, 0 missing
git status --short .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01 \
                .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01
  -> empty (neither tree was modified)
```

The predecessor's dispositions are carried forward, not re-derived:
`HEP_CEL_EXECUTION_BOUNDARY_QUALIFIED`, evaluator
`@marcbachmann/cel-js@8.0.0`, with **OS capability isolation explicitly NOT
established**. Language and evaluator selection are **not reopened** by this
ACT.

## 3. The actual extension-host runtime

| Fact | Value | Where it is decided |
|---|---|---|
| Extension host runtime | Node (Electron's Node), not Bun | `apps/vscode` loads `dist/extension.js` as CommonJS under the extension host |
| Bundler | esbuild | `apps/vscode/esbuild.mjs` |
| Bundle output | `apps/vscode/dist/extension.js` (and `dist-standalone/`) | `apps/vscode/package.json` scripts `package`, `esbuild.mjs --production` |
| Packaging | `@vscode/vsce` | `apps/vscode/package.json` `vsce:prepublish` |
| Standalone CLI | `scripts/package-standalone.mjs`, pinned Node ABI | `apps/vscode/package.json` `postcompile-standalone` |
| Process model | one extension host per VS Code window; many tasks inside it | `apps/vscode/src/extension.ts`, `src/core/controller` |
| Runtime data | file-backed stores under the Cline data dir (`globalState.json`, `secrets.json` mode 0600, `workspaces/<hash>/`) | `src/shared/storage/` |

**Consequence for this ACT.** The trusted policy host must be able to run *in*
the extension host (Node) and to spawn a *Node* evaluator child. It therefore
targets Node, not Bun, and it declares Node as its evaluator runtime. The host
is implemented as a **standalone SDK package** (`sdk/packages/policy-host`) so
that it can be consumed by the extension host, the CLI and the JetBrains host
without any of them owning the policy authority.

## 4. Packaging configuration

- `apps/vscode/package.json` is the VSIX manifest; `files`/`vscode:prepublish`
  control what ships.
- `bun run build:sdk` builds every package under `sdk/packages/*`; the root
  workspace glob `sdk/packages/*` already covers the new package, so no
  workspace edit was required.
- `sdk/scripts/check-publish.ts` publishes every package that is **not**
  flagged `internal`. The new package is flagged `"internal": true` and
  `"private": true`, so it is **not** published and **not** packaged into the
  VSIX. This is a deliberate non-claim: the host is reusable in-repository,
  and it is not a released artifact of this ACT.

## 5. PCK / FWL evidence authorities

| Role | Path | Authority note |
|---|---|---|
| Canonical ACT documents | `.factory/acts/` | `factory/acts/` is forbidden by `leamas ledger validate` |
| Canonical execution evidence | `.factory/evidence/<ACT-ID>/` | 436 pre-existing evidence directories |
| Canonical ledger | `.leamas/ledger/` with `CANONICAL-MANIFEST.sha256` | the manifest is the ledger's own digest authority |
| Ledger CLI | `leamas ledger …` | `leamas ledger validate` → **PASSED** at this ACT's entry |

`leamas ledger validate` was run at entry and reported `ledger validation
PASSED`. The ledger is the only mutable engineering-state authority; no
parallel bookkeeping structure was introduced.

## 6. Task identity and diagnostic transport

- **Task identity**: `taskId` is the stable per-task identifier, typed in
  `apps/vscode/src/sdk/task-work-ledger/contracts.ts` and carried by the
  durable task ledger (`coordinator.ts` refuses a snapshot whose `taskId`
  differs from the caller's). The task work ledger additionally carries
  `sessionId` and `revision`.
- **Diagnostic transport**: extension host ↔ webview is gRPC over VS Code
  `postMessage`, with the schemas in `apps/vscode/proto/cline/*.proto` and
  the generated clients under `apps/vscode/src/generated/`. Diagnostics that
  stay inside the host live in `apps/vscode/src/sdk/*diagnostic*.ts`.

**Consequence for this ACT.** The compaction-hook contract needs a *scoped*
invocation identity so that a result can be rejected as stale without
suppressing a concurrent, unrelated task's result. The existing vocabulary
supplies exactly that: `taskId` + `sessionId` + a monotonic `revision`, plus
the per-hook `hookName` already present in `apps/vscode/proto/cline/hooks.proto`.
The host's invocation identity is composed from those existing names rather
than from a new identifier scheme.

## 7. What the acting agent can modify

Measured, not inferred from paths:

- The acting agent can modify **every tracked file in this repository**,
  including `tools/hep-qualification/**`, `.factory/acts/**`,
  `.factory/evidence/**` and any SDK package source.
- The acting agent can modify the **installed extension's own source tree**
  and therefore the **evaluator implementation and its dependency closure**
  (`@marcbachmann/cel-js` is a `node_modules` artefact of the checkout and is
  re-installable).
- The acting agent runs as the **same OS user** as the extension host, so a
  spawned evaluator child inherits that user's filesystem and network reach
  unless an OS sandbox profile is applied.
- The acting agent can write to the Cline data dir (`secrets.json`,
  `globalState.json`), therefore **a digest stored beside a mutable artifact
  is not a trusted root** — neither the policy file, nor the worker script,
  nor the admission record may be trusted merely because it sits next to
  something else.

**No inference of immutability was made from installation paths, directory
names or file ownership.**

## 8. Trust-anchor determination

Searched for an existing trust anchor that could support policy admission:
signing keys, an admission registry, an approval store, a code-signing or
manifest-verification mechanism.

Result: **none exists** that can carry policy admission. What exists is:

| Facility | What it is | Can it be the admission trust root? |
|---|---|---|
| `~/.cline/data/secrets.json` (0600) | file-backed secret store, host-owned | It is *storage*, not *authority*; and the acting agent can write it |
| `.leamas/ledger/CANONICAL-MANIFEST.sha256` | digest manifest of the ledger records | It is the ledger's integrity mechanism; it says nothing about a policy's authority, and the acting agent can rewrite it |
| `apps/vscode/src/shared/storage/adapters.ts` | HMAC helper for a different concern | Reusable primitive, but **not** an authority: it is a keyed digest, and no key is held outside the agent's reach |

### 8.1 The operator-controlled admission boundary (explicitly defined)

Because no trust anchor exists, the admission boundary is defined explicitly,
as the ACT requires, **without inventing cryptographic infrastructure**:

> **Admission authority = an operator-controlled registry directory supplied
> to the host at construction time, OUTSIDE the agent-writable scope of the
> process that would otherwise be able to author a policy.**

Concretely, the host is constructed with a `trustedAdmissionRoot` directory
path. The host:

1. **never accepts an admission object from a caller** — the public API takes
   policy *source bytes* and a hook, and the host resolves the admission
   record itself from the operator-controlled registry;
2. refuses any record that is not present in that registry, or whose
   self-digest does not match its content, or whose approval state is not
   `approved`;
3. binds the record to the *live* identities — the contract digest, the
   evaluator implementation identity and the evaluator **artifact closure**
   digest computed from the bytes actually about to be executed — and refuses
   any mismatch;
4. binds the record to the *exact policy source bytes* about to be executed,
   so a substituted source cannot reuse an approved admission.

The registry directory is the operator-controlled boundary. Its own
integrity is **the operator's responsibility**, and this ACT states plainly
that in the environment in which it was executed, the acting agent also had
write access to the filesystem location used to demonstrate the mechanism.
That is precisely why the supported trust class is **operator-approved
policies only** and not arbitrary agent-authored policies.

## 9. W0 acceptance

- Repository identity established and recorded (§1). OK
- Predecessor evidence conserved byte-for-byte and verified (§2). OK
- Extension-host runtime, packaging configuration, PCK/FWL evidence
  authorities, task identity and diagnostic transport inspected in the actual
  repository (§3–§6). OK
- The set of artefacts the acting agent can modify determined by measurement,
  not by inference from paths (§7). OK
- The smallest existing trust anchor identified, or the operator-controlled
  admission boundary explicitly defined (§8). OK — no existing anchor
  qualifies; the boundary is defined and the limitation is recorded.

**W0 HALT conditions:** none triggered.

