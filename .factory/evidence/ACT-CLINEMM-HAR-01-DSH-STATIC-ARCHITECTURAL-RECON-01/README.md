# ACT-CLINEMM-HAR-01 — DSH Static Architectural Reconnaissance

Campaign: HAR (Harness Architecture Reconnaissance)
Date: 2026-12-18
Executor: codium-clinemm4
Mode: STATIC-ONLY / READ-ONLY UPSTREAM / EVIDENCE-ONLY TARGET COMMIT
Implementation authority: NONE

## Purpose

Comparative architectural reconnaissance between ClineMM and DeepSeek Harness (DSH) at pinned Git identities. This dossier records source-backed correspondence, mechanism findings, static adversarial falsification and bounded adoption candidates. It does not implement any change, does not authorize implementation, and does not claim runtime or product qualification.

## Subjects (frozen at entry)

| Role | Repository | Branch | Commit | Tree |
| --- | --- | --- | --- | --- |
| target / comparative | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` (`git@github.com:s1onique/clinemm.git`) | main | `a4149a3e7a27fe4a0e812b52a6b414bb4f17c15b` | `b8cde1828ed9e86bc7c344a064a3b01ee9b83e62` |
| comparative | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/deepseek-harness` (`https://github.com/deepseek-ai/deepseek-harness.git`) | master | `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` | `50ec9a28326696d59225d524c65c8470f795f14d` |

W0 admission: ADMITTED. Both roots distinct, expected remotes, clean tracked worktrees, no in-progress Git operations. ClineMM protected stash `stash@{0}` recorded by identity only. DSH upstream license MIT (Copyright (c) 2026 DeepSeek) plus THIRD_PARTY_NOTICES.md (presence recorded; contents not inspected). No source was copied into this repository.

## Execution and epistemic status

- `RUNTIME_EXECUTION=NOT_EXECUTED`
- `FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED`
- `LIVE_QUALIFICATION=NOT_EXECUTED`
- `PRODUCTION_DELTA=NONE`
- `DSH_MUTATION=NONE`

Every finding is static. Existing ClineMM tests/Dafny proofs and DSH test files are cited only as source identity, not as executed results. No DSH code was launched, installed, built, tested, or imported. Git inspection used `GIT_OPTIONAL_LOCKS=0` and object reads (`git show`, `git ls-tree`, `git grep`, `git rev-parse`).

## Artifact inventory

| File | Role |
| --- | --- |
| `README.md` | this overview and method |
| `subjects.json` | frozen subject identities, worktree/stash state, inspection policy |
| `source-index.json` | indexed source references (`DSH-01..DSH-29`, `CM-01..CM-20`) with commit, path, full blob id, inclusive line range, symbol, role, explanation |
| `mechanism-matrix.json` | canonical findings population: exactly H01–H12 |
| `mechanism-matrix.md` | deterministic rendering of `mechanism-matrix.json` (JSON is canonical) |
| `lifecycle-and-authority.md` | DSH and ClineMM lifecycle/authority maps, similarities, differences, unknowns |
| `falsification-register.md` | F01–F10 static adversarial scenarios with conclusions and future witnesses |
| `adoption-queue.md` | five bounded candidates plus rejected ideas |
| `qualification.json` | frozen identities, counts, gate outcomes, blockers |
| `raw/` | bounded command receipts (identity, inventory, searches, validation) |
| `SHA256SUMS` | deterministic SHA-256 manifest of all regular files in this root except itself |

## Method summary

1. W0 admission and source freeze (`raw/00-clinemm-identity.txt`, `raw/01-dsh-identity.txt`).
2. W1 DSH production seams first: session event vocabulary, agent loop, inbox, assistant-stream, checkpoint policy, retry, tool pipeline, persistence lease, session append contract, architecture documentation.
3. W2 ClineMM corresponding seams: pending-prompt wire types and host facade, turn-phase claim registry, Elm completion authority and deferred barrier adapters, coordinator straggler guard and commit path, approval identity, before-model checkpoint, compaction adapter, StateManager, durable containment vocabulary, message translator, runtime event union.
4. W3 static adversarial falsification F01–F10 (no execution, no synthetic traces, no formal model).
5. W4 lifecycle/authority maps and adoption queue.
6. W5 validation and evidence-only commit.

## Evidence labels used

REAL_SOURCE, STRUCTURAL, DOCUMENTED, INFERRED, NOT_ESTABLISHED, NOT_EXECUTED. No LIVE / REAL_RUNTIME / PROVEN labels are used for static findings.

## Review severity and disposition

See `qualification.json` for gate outcomes, counts by disposition/evidence class and F outcome, and unresolved blockers. This dossier is input to a later operator decision; it does not authorize implementation.
