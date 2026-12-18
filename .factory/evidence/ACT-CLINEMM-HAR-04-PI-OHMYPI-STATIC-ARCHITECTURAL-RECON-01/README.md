# ACT-CLINEMM-HAR-04 — Pi and Oh-my-pi Static Architectural Reconnaissance (Evidence Only)

Static, read-only paired architectural correspondence between the pinned Pi checkout, the pinned Oh-my-pi (OMP) checkout and ClineMM (`8902f5ce34de937c9d7b84df2b061d402978d10b`). This dossier is **evidence only**: `RUNTIME_EXECUTION=NOT_EXECUTED`, `FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED`, `LIVE_QUALIFICATION=NOT_EXECUTED`, `PRODUCTION_DELTA=NONE`, `PI_MUTATION=NONE`, `OMP_MUTATION=NONE`, `PUSH=NOT_PERFORMED`.

## Frozen subjects

- **ClineMM** (comparison/target subject): HEAD `8902f5ce34de937c9d7b84df2b061d402978d10b`, tree `c79ecbe27704078868cda5a09e965ec95fdce83c`, branch `main`, clean at entry, protected stash preserved by identity (`2419b000f533af247bce3457bbfa29118e96eb35`).
- **Pi** (read-only subject): origin `earendil-works/pi`, HEAD `a2f9e2d7d2b903a85286486cb270e904c81bba52`, tree `e359a401ef9f52fda55edafc464bda7b9c0f6b7d`, branch `main`, clean, `pi-monorepo`, `pi-agent-core`/`pi-coding-agent` 1.10.0, license MIT. All source inspected via pinned Git objects only.
- **Oh-my-pi** (read-only subject): origin `can1357/oh-my-pi`, HEAD `d934ed035eb7417ee0f0e8ecd5a15439437a6f6d`, tree `2e243335fa9355e1050150320c2422145c9050f0`, branch `main`, clean, `omp`, `pi-agent-core`/`pi-coding-agent` 19.8.2, license MIT. All source inspected via pinned Git objects only.
- **Prior dossiers**: HAR-01 manifest verified (15 entries, 0 failures; delivery commit is an ancestor of ENTRY_HEAD; evidence subtree identical). HAR-02 and HAR-03 manifests verified (14 entries each, 0 failures); their reported delivery commits are not ancestors of ENTRY_HEAD but their evidence subtrees are **byte-identical** between delivery commit and ENTRY_HEAD. Prior D2 dispositions carried forward.

## Selected runtime

- **Pi**: the `@earendil-works/pi-agent-core` loop (`packages/agent/src/agent-loop.ts`, `runLoop`) driven by an `Agent` instance and wrapped by `pi-coding-agent`'s `AgentSession`. The standalone `packages/durable` harness package exists in the monorepo but was not referenced by the sampled coding-agent path (bounded negative).
- **OMP**: the `@oh-my-pi/pi-agent-core` loop (`packages/agent/src/agent-loop.ts`) with a pre-dispatch prepare phase (id repair, validation, `beforeToolCall`) and an optional speculative stream-execution coordinator wired by `packages/coding-agent/src/task/speculative-launch.ts` and `src/speculation/host.ts`.
- **Paired lineage**: `LINEAGE_NOT_ESTABLISHED` by ancestry (two separate repositories, no common ancestor locally, no object copying). Paired labels are semantic: manifests and every compared path blob differ; OMP-only mechanisms (speculative task launch, hash-anchored read/edit, scoped memory backend) are labelled `OMP_ONLY_AT_SUBJECT`, meaning observed in OMP and not found in the sampled Pi, not necessarily invented by OMP.

## Artifacts

- `subjects.json` — pinned identity, license, generation and parent-custody metadata.
- `source-index.json` — 88 pinned references (33 PI-xx, 34 OMP-xx, 21 CM-xx), each with commit, tree, blob, path, inclusive line range, symbol, role and anchor; blobs and bounds validated against pinned commits. CM anchors reused from HAR-03 and re-verified byte-identical at ENTRY_HEAD.
- `mechanism-matrix.json` / `mechanism-matrix.md` — exactly H01–H12 correspondence (deterministic rendering of the JSON).
- `lifecycle-and-authority.md` — W1 authority/lifecycle maps for Pi and OMP with fork delta overlay; W2-A tool authority boundary and issue #2113 classification; W2-B speculative subagent launch trace and authority assessment; W2-C session/compaction/persistence; W2-D editing and memory.
- `falsification-register.md` — F01–F10, every row `RUNTIME_STATUS=NOT_EXECUTED`.
- `adoption-queue.md` — nine-row C1–C9 inherited crosswalk, five selected findings/actions, rejected patterns, unresolved rows and first-wave synthesis.
- `qualification.json` — machine-readable qualification record and validation receipts.
- `raw/` — bounded identity, parent-custody, search and validation receipts.
- `SHA256SUMS` — deterministic manifest over regular files in this root (excluding itself).

## Headline findings

1. **Single-version tool-call argument binding (H06/H01, NEW candidate)**: OMP runs id repair, validation and `beforeToolCall` in a pre-dispatch phase before `message_start`/`message_end`, revalidates a hook `args` revision and bakes it into the message so history, events, persistence, replay and execution agree (OMP-01); result messages are held to call order (OMP-02). Pi validates then calls `beforeToolCall` with no argument-rewrite channel (PI-03, PI-11).
2. **OMP speculative subagent launch — REJECT_WEAKER_GUARANTEE (H07)**: `task.speculativeLaunch` defaults to true (OMP-19) and a child run can launch from a partial streamed `tasks[]` item behind a policy gate that vetoes only when extension lifecycle handlers, non-auto-allow approval or interceptor rules exist (OMP-16). Abort/adopt-reconciliation runs after launch; abort is a cancellation request and cannot revoke an already performed effect. Rejected for effects; only a bounded pure-preparation investigation could be proposed later.
3. **Issue #2113 discriminator (H03/H06/F09)**: Pi default path `SOURCE_PATH_EXCLUDES_REPORTED_RACE` — interception lives in agent-core hooks installed by the session (PI-18/PI-03) and `message_end` is awaited through `processEvents`, which awaits every listener sequentially (PI-16, PI-09). OMP excludes the race by running hooks before `message_end` (OMP-01) but `#emit` does not await listeners (OMP-20). Neither is a durable flush and neither orders concurrent sibling effect completion.
4. **TOCTOU limit on hash-anchored edits (H09)**: OMP read mints a whole-file content-hash tag only for whole-line windows (OMP-26), with session-scoped seen-line provenance (OMP-25); the observed edit path compares expected content against pre-write bytes **after** write (OMP-27), so a validation-to-write race is not excluded.
5. **Memory trust boundary (H09/D2)**: OMP `memory.backend` default `off` (OMP-28); `recall` is read-approval, `retain` with global scope requires write approval (OMP-29, OMP-30); retained metadata carries session_id/cwd/source/veracity (OMP-31); Hindsight subagents alias the parent bank (OMP-32); the documented contract states recalled memory is background context, not instructions, and first-turn recall is stored as a `memory_recall` session entry (OMP-33 — DOCUMENTED). No ClineMM memory seam was located this pass.

## Disposition

**D2 — PI_OMP_STATIC_ARCHITECTURAL_CORRESPONDENCE_PARTIAL**: meaningful pinned correspondence/deltas with honestly unresolved rows (H04, H11, H12; C1/F07 durability; C7 manifest capability; C3/F01 durable admission; cross-process exclusion; hash-anchor validation-to-write race; memory cross-project leakage; OMP compaction path not inspected); validated evidence-only local commit.
