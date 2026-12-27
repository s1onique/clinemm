# Provenance — `codebase-design`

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
| `DEEPENING.md` | `skills/engineering/codebase-design/DEEPENING.md` | `f3dd099ce99289bd213914d8ee3e2429b78309c3957ca4583f7659551b1d53c1` | `f3dd099ce99289bd213914d8ee3e2429b78309c3957ca4583f7659551b1d53c1` | verbatim |
| `SKILL.md` | `skills/engineering/codebase-design/SKILL.md` | `2c20617f87ec8af6a434859f381b2f061a69b530444e74eb39e78bb016a6d1e2` | `370a5ba2c1e1a972b3076ce9d088cee5033d3181e0f6e650c089ce4478104ca5` | adapted (see below) |
| `LICENSE` | `LICENSE` | `0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5` | `0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5` | verbatim |

Upstream files intentionally **not** vendored, and why:

- `skills/engineering/codebase-design/DESIGN-IT-TWICE.md` — it prescribes spawning
  3+ parallel sub-agents and depends on upstream `GLOSSARY.md` (the
  `domain-modeling` vocabulary, which is NOT adopted here). Adopting it would
  import an orchestration pattern and a dangling reference. The single pointer to
  it in `## Going deeper` was therefore removed (see below).
- `agents/openai.yaml` — upstream host manifest; not part of this repository's
  skill format.

## Local adaptation (SKILL.md)

1. **Frontmatter** — `name` unchanged. `description` rewritten from the upstream
   description (a "shared vocabulary" ask that also advertises "when another skill
   needs the deep-module vocabulary") to a ClineMM-scoped description naming the
   activation surface and the non-target ("not bug repair"), so an ACT that has
   already frozen the seam does not load it. `license: MIT` added.
2. **Local adoption note** — a block-quoted note after the frontmatter: pinned
   provenance; **advice only**; precedence of `clinemm-architecture`, the
   qualification model and the authorizing ACT; no refactoring authority; and an
   explicit guard that a seam protecting a proof, an authority boundary or the
   host/adapter composition must not be deleted on the strength of a metric,
   adapter count or style preference alone.
3. **`## Going deeper`** — the bullet pointing at the un-vendored
   `DESIGN-IT-TWICE.md` was removed; the `DEEPENING.md` bullet is kept verbatim.

The retained levers — depth-as-leverage (not line ratio), the deletion test,
locality/leverage, "the interface is the test surface", "two adapters means a real
seam" — are upstream text unmodified.

## Reference resolution

`SKILL.md` points at [`DEEPENING.md`](DEEPENING.md); `DEEPENING.md` points back at
[`SKILL.md`](SKILL.md). Both are sibling files in this directory. No path escape,
no symlink, no executable reference.
