# Provenance — `factory-retro`

**Adaptation, not a vendored copy.** `SKILL.md` in this directory is an original
ClineMM text that adapts the upstream `retro` skill. It is NOT byte-identical to
the upstream file and must not be presented as such.

Upstream: <https://github.com/mattpocock/skills>
Pinned commit (`UPSTREAM_HEAD`): `a4351dd7ce7ab86cc94a183efb05abaccbae2470`
(commit date 2026-12-27T21:33:39Z, tree `65e64e077887b86c934be8ecd816e1cd0180a8f1`).
Upstream `main` is mutable; this pin is frozen. No automatic update.

License: MIT — the upstream `LICENSE` is reproduced verbatim in this directory as
`LICENSE` and must travel with any text derived from it.
Copyright (c) 2026 Matt Pocock.

## Files

| Installed file | Upstream path at the pin | Upstream SHA-256 | Installed SHA-256 | Classification |
| --- | --- | --- | --- | --- |
| `SKILL.md` | `skills/engineering/retro/SKILL.md` | `627dbb53d8d985bac9c0b13013e0f343ae975edd8ab0a213f6a18c649f2ff0e1` | `7e5f44099b35f8ff327b4bf296922d0f34f426cc4cb9e1d10d2c1d200073310a` | **original adaptation** |
| `LICENSE` | `LICENSE` | `0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5` | `0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5` | verbatim |

## Delta against upstream `retro`

Kept (the intent worth carrying over):

- explicit user invocation only (`disable-model-invocation: true`, YAML Boolean);
- read the real evidence for the specified session before recommending anything;
- look for candidates in the usability-of-the-agent's-environment categories
  (navigation, automated checks, coding standards, steering-file size, tool
  economy, no-ops, information access) — re-expressed as ClineMM's categories;
- prefer a deterministic check for a mechanical mistake over new prose;
- present candidates ranked, most severe first.

Replaced or removed:

| Upstream | ClineMM `factory-retro` | Why |
| --- | --- | --- |
| `name: retro` | `name: factory-retro` | Namespaced to Factory and to this repo's evidence model. |
| `Call the Skill tool with writing-for-agents` as step 1 | not a step; only mentioned as something that may inform an approved instruction proposal | A user-invoked skill must not chain into another user-only skill, and no automatic fan-out is wanted. |
| "search through session logs on this machine" | read-authorized Factory evidence only: ACT terminal report/`MANIFEST.md`, the subject it binds, committed diagnostic/receipt exports, existing trace/ledger telemetry | Unrestricted session-log hunting violates custody and reads private data; the Factory evidence chain is the real source of truth here. |
| No stated output shape | explicit ranked ≤3 advisory with evidence pointer, causal confidence, category, minimal change, owner/seam, effort and an acceptance criterion; `NO_CHANGE_RECOMMENDED` allowed | The advisory must be actionable and falsifiable, and "nothing to change" must be a legitimate result. |
| Category taxonomy as headings only | categories plus a discrimination step (terminal success ≠ engineering result, rounds ≠ provider calls, exit ≠ claim, proof ≠ correspondence, live ≠ source-only) | Ledger/ACT telemetry is easy to over-read; the discrimination step keeps claims honest. |
| Implicit advice-only framing | explicit boundaries section: no edit, no ACT, no policy change, no ledger settlement, no issue/ticket/PR, no commit/push, no follow-up task | Factory has a ledger and an ACT authority; a retrospective must not mutate them or start successor work. |
| `CODING_STANDARDS.md`, "guardrail", global `AGENTS.md` levers assumed to exist | neutral wording: existing owner/seam, existing guardrail | Those files are not part of this repository's contract; naming them would prescribe an out-of-scope regime. |

No upstream text was copied verbatim into this `SKILL.md`; the shared intent is
re-expressed for ClineMM. The MIT notice above still applies to the derivation.

## Reference resolution

`SKILL.md` links no local file; `PROVENANCE.md` and `LICENSE` are data files in
this directory, not skills. No path escape, no symlink, no executable reference.
