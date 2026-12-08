# ARM A — Incumbent Factory Procedural Instruction Manifest

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01`
Item: `arm-a-instructions`

Frozen source identity: `git rev-parse HEAD` = `06c45233a03877a8bda753f4778a15aed6f58651`,
working tree clean at measurement time (`git status --short` empty).

Purpose: pin exactly which incumbent Factory procedural instructions constitute the
Arm A condition, so both arms can be constructed from the same source identity while
differing in exactly one variable — instruction content.

---

## 1. Classification of the incumbent instruction surface

The incumbent surface is split by **when it occupies model context**, because that is
what the primary endpoint (expenditure per verified outcome) actually charges for.

| # | Surface | Path | Class | Why |
|---|---|---|---|---|
| 1 | Workspace agent instructions | `AGENTS.md` | **ALWAYS-LOADED** | Workspace-level agent guidance, present for every turn. |
| 2 | Workspace rules | `.clinerules/*.md` (9 files) | **ALWAYS-LOADED** | Loaded by the incumbent rule loader (see §2). |
| 3 | Workflow procedures | `.clinerules/workflows/*.md` (7 files) | **ON-DEMAND** | Under a sub-directory the loader explicitly excludes from rule loading. |
| 4 | Hooks documentation | `.clinerules/hooks/README.md` | **ON-DEMAND** | Same exclusion list. |
| 5 | Skills | `.claude/skills/*/SKILL.md` (8 files) | **ON-DEMAND** | Catalog descriptions are visible; bodies enter context only when invoked. |
| 6 | Factory orientation | `.factory/README.md` | **ON-DEMAND** | Repository documentation, not injected by a loader. |

The **Arm A treatment variable is #1 + #2**, the always-loaded procedural instruction
set. #3–#6 are not injected automatically and are therefore held constant across arms
rather than treated.

## 2. Why #2 is always-loaded — the loader, cited

`apps/vscode/src/core/context/instructions/user-instructions/cline-rules.ts`:

- `refreshClineRulesToggles` resolves workspace rule directories through the **same
  shared resolver the SDK runtime loads rules with** —
  `resolveWorkspaceRulesConfigPaths(workingDirectory)` — covering both supported
  layouts, the legacy `.clinerules` directory and `.cline/rules`
  (`cline-rules.ts:220-233`).
- `CLINERULES_EXCLUDED_SUBDIRECTORIES` lists exactly
  `.clinerules/{workflows,hooks,skills}`, so those sub-directories do **not** become
  rules (`cline-rules.ts:20-26`), which is why #3–#5 are classified ON-DEMAND.

Consequence used by this experiment: the treatment injection needs **no production
change**. An isolated arm directory that contains `.clinerules/FACTORY-LEAN.md` and
does *not* contain the incumbent `.clinerules/*.md` or `AGENTS.md` delivers Arm B
through the existing, unmodified loader; the same directory shape without
`FACTORY-LEAN.md` and with the incumbent files restores Arm A.

## 3. Measured volume — ALWAYS-LOADED (the treatment variable)

Measured with `wc -c`:

| File | Bytes |
|---|---|
| `AGENTS.md` | 11,716 |
| `.clinerules/cline-overview.md` | 27,191 |
| `.clinerules/general.md` | 15,340 |
| `.clinerules/sdk-transport-integration.md` | 8,150 |
| `.clinerules/debug-harness.md` | 6,997 |
| `.clinerules/protobuf-development.md` | 3,528 |
| `.clinerules/bun-and-node.md` | 2,873 |
| `.clinerules/storage.md` | 2,875 |
| `.clinerules/network.md` | 2,725 |
| `.clinerules/sdk-migration.md` | 1,266 |
| **Total (10 files)** | **82,661** |

## 4. Measured volume — ON-DEMAND (held constant, not treated)

| Group | Files | Bytes |
|---|---|---|
| `.clinerules/workflows/*.md` | 7 | 49,367 |
| `.clinerules/hooks/README.md` | 1 | 14,585 |
| `.claude/skills/*/SKILL.md` | 8 | 104,378 |
| `.factory/README.md` | 1 | 1,325 |
| **Total** | **17** | **169,655** |

## 5. Treatment comparand

Frozen Arm B artifact:
`.factory/acts/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01/FACTORY-LEAN.md`
sha256 `5ae53b56ce388a243a07e4fd7ad25bc44901fe9ebf58e193e3ed0e1aae3f437d`,
61 lines, **2,500 bytes**.

| Quantity | Arm A | Arm B | Delta |
|---|---|---|---|
| Always-loaded procedural instruction bytes | 82,661 | 2,500 | −80,161 (−96.98%) |
| Always-loaded files | 10 | 1 | −9 |
| Estimated tokens (§6) | ≈20,665 | ≈625 | ≈−20,040 (−97%) |
| Ratio | 33.1× | 1× | — |

## 6. Token estimation method and its limits

Token figures are **estimates** from an explicit, reproducible rule: `bytes / 4`.
That rule is stated so the number can be re-derived, and it is deliberately not
presented as tokenizer-accurate for any particular provider. Markdown prose with
dense punctuation typically tokenizes worse than 4 bytes/token, so the true
always-loaded volume is more likely **above** these estimates, which if anything
understates the treatment's context reduction.

No claim is made here about how much of that context is actually *charged*, because
prompt caching and provider-specific truncation are outside this item's scope; the
FEM analyzer measures charged expenditure from `usage-observability`, not from this
manifest.

## 7. What this manifest does NOT claim

- It does **not** claim the incumbent instructions were observed reaching a live model
  in this session. Delivery to a live model is owed by `execute-pair`.
- It does **not** claim that a smaller instruction surface produces lower expenditure.
  That is precisely the untested hypothesis, and this ACT is a screening pair, not a
  superiority proof.
- It does **not** claim any production behaviour delta: no file listed here was
  modified.
