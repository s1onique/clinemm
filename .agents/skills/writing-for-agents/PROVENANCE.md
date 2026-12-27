# Provenance — `writing-for-agents`

Upstream: <https://github.com/mattpocock/skills>
Pinned commit (`UPSTREAM_HEAD`): `a4351dd7ce7ab86cc94a183efb05abaccbae2470`
(commit date 2026-12-27T21:33:39Z, tree `65e64e077887b86c934be8ecd816e1cd0180a8f1`).
Upstream `main` is mutable; this pin is frozen. No automatic update.

License: MIT — the upstream `LICENSE` is reproduced verbatim in this directory as
`LICENSE` and must travel with the vendored text.
Copyright (c) 2026 Matt Pocock.

## Files

| Installed file | Upstream path at the pin | Upstream SHA-256 | Installed SHA-256 | Classification |
| --- | --- | --- | --- | --- |
| `SKILL-MECHANICS.md` | `skills/productivity/writing-for-agents/SKILL-MECHANICS.md` | `c768e6307c7c10728c401c213f2c4ba71c542127eeb7ad2956aabd15a0fa0059` | `c768e6307c7c10728c401c213f2c4ba71c542127eeb7ad2956aabd15a0fa0059` | verbatim |
| `SKILL.md` | `skills/productivity/writing-for-agents/SKILL.md` | `551adca942227b44192edba88acd4e8db911f0121ce58ad16944ccf6a896a74a` | `13c8309959bce210ae1bc58c4032ae1544f3492d0abd72a7007ae924ced672b7` | adapted (see below) |
| `LICENSE` | `LICENSE` | `0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5` | `0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5` | verbatim |

## Local adaptation (SKILL.md)

The body from `## Context pointers` onward is upstream text, unmodified. The
differences are:

1. **Frontmatter** — `name` unchanged. `description` rewritten from the upstream
   *"Writing documents for agents. Use when creating or editing skills, or
   modifying AGENTS.md or CLAUDE.md."* to a shorter ClineMM-scoped description
   that also names the non-target ("not ordinary implementation work"), so the
   skill is not loaded for ordinary implementation. `license: MIT` added.
2. **Local adoption note** — a block-quoted note inserted after the frontmatter,
   declaring: pinned-commit provenance (this file), that editing instruction
   surfaces is subject to operator authority and the repository L0/L1 precedence,
   that the skill grants no authority to rewrite instructions, that nothing in it
   is applied automatically, and the pointer to `SKILL-MECHANICS.md`.

Nothing was removed from, or reordered in, the upstream body. The upstream
`AGENTS.md`/`CLAUDE.md` mentions inside the body are references to documents a
reader might be *writing*, not instructions to follow, and are kept verbatim.

## Reference resolution

`SKILL.md` points at [`SKILL-MECHANICS.md`](SKILL-MECHANICS.md), a sibling file in
this directory. There is no path escape, no symlink and no executable reference.

`writing-for-agents` grants no authority: editing skills, ACT instructions or
`AGENTS.md` remains subject to the operator and to the always-loaded contract.
