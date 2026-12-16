# EAC-06 — incident classification

Incident `manual-incident-mxpo5n54-1-1zxtq5`, task/session `1797396704034_3mk1v`, epoch 2,
runtime `4.1.26-ae311db34` (source `ae311db343e2`), provider/model `openai-compatible` / `deepseek-v4.1-flash`.

## 1. What the archive actually contains

The incident ZIP's own summary reports `evidence.classification = CAPTURE_INSUFFICIENT`,
`observedPhase = UNOBSERVED`, `completionCommitted = UNOBSERVED`, and `completion-timeline.jsonl`
contains exactly one record: `stage=manual_operator_report, holdReason=operator_reported`.
The archive therefore carries **no instrumented publication cardinality**. The
"two visible completion reports" observation is **OPERATOR-REPORTED**, not measured.

What the archive *does* measure (``evidence-completion-flight-recorder.jsonl``,
``evidence-continuation-cardinality.jsonl``):

| eventSeq | time (UTC) | stage | outcome |
|---|---|---|---|
| — | 2026-12-16T05:02:24 | wake_created | background_terminal job `cmd_mxpnvoa4f3epsd98` |
| — | 2026-12-16T05:02:27 | wake_created | background_terminal job `cmd_mxpnyb5hqryiew22` |
| 41914 | 05:03:35.926 | completion_attempt | **held** — `suppress_originating_completion`, `outstandingAutonomousWork=true` |
| 41915–41916 | 05:03:35.926 | barrier_registration | registered / `held_phase_published` (phase `resumable`) |
| 41917 | 05:03:35.968 | marker_clearance | released |
| 41918 | 05:03:35.970 | completion_authority | **withheld** — `elmDecision=hold`, `elmReason=pending_prompt` |
| 41920 | 05:03:41.191 | completion_attempt | not_held |
| 41921 | 05:03:41.211 | completion_authority | **withheld** — `elmDecision=hold`, `elmReason=active_run` |
| 41922 | 05:03:41.223 | marker_clearance | released |
| 41923 | 05:03:41.223 | completion_authority | **authorized** |
| 41924 | 05:03:41.223 | completion_authority | **committed** (phase `completed`) |

**Measured: 2 completion proposals, 4 authority observations, exactly 1 authoritative commit.**
I01 holds on the incident itself.

## 2. Report identity (REAL, from the persisted SDK session)

The persisted production SDK history holds **exactly two** `submit_and_exit` tool calls —
there is no third candidate and no ordinary-prose candidate:

| Field | Report A | Report B |
|---|---|---|
| SDK message identity | `msg_Mpomb7cw` (source index 278) | `msg_HFB-45F4` (source index 282) |
| Content block identity | `chatcmpl-tool-a5a75316ba01f17c` | `chatcmpl-tool-bb802eacadd41a15` |
| Block type | `tool_use` | `tool_use` |
| Tool | `submit_and_exit` | `submit_and_exit` |
| Argument | `summary` = `## ACT-CLINEMM-VTK-03-C1 — terminal summary` | `summary` = `## ACT-CLINEMM-VTK-03-C1 — final conclusion` |
| Authority decision | withheld (`pending_prompt`) | authorized → committed |
| Publication owner | message translator (completion-tool `content_end`) | message translator + `promoteCompletionAuthorityMarker` |
| Terminal authority marker | none | `isAuthoritativelyCompletedResult: true` |

Both reports are **completion proposals**, not ordinary assistant prose. `H2` is rejected.

## 3. Verdict on the cardinality claim

The two proposals are **structurally different objects**: A is a held proposal whose content is
conserved as non-authoritative historical activity; B is the single authorized terminal report.
Executed on the real production seam (EAC-06 witness E01) the incident shape yields
`AUTHORITY_COMMITS=1`, `AUTHORITATIVE_VISIBLE_REPORTS=1`, `HYDRATED_AUTHORITATIVE_REPORTS=1`,
`HYDRATED_FRAMED_REPORTS=1`, with report A's text conserved verbatim.

The literal `TERMINAL_PUBLICATION_COUNT > 1` claim is therefore **not reproduced** on this
subject for this incident shape. See `production-seam.md` §4 for the residual shape that IS
amplified, and §5 for the bounded successor.

## 4. W7 — work-plane closure anomaly

Before the first proposal the transcript shows a `run_commands` rejection:
`twl_work_plane_admission_denied: no item owns the execution quantum and no item is eligible to
take it … Every recorded obligation is settled … Conclude the run through the existing completion
authority (submit_and_exit)`.

| Field | Value |
|---|---|
| Action classification | `run_commands` read-back verification command |
| Work-plane state | all recorded obligations settled (`mandatoryOutstandingCount=0`; 2 verified, 1 attested) |
| Admission decision | refused, before execution |
| Execution invoked | no |
| Classification | **`EXPECTED_ADMISSION_REFUSAL`** |
| Coupled to the primary defect | **no** — the refusal precedes proposal A and changes no publication state |
| Independent successor required | **no** — the refusal is the existing admission authority acting correctly |

The lost read-back is a **documentary** consequence: the model could not re-read `HEAD`/`status`
after settling its last obligation. No runtime repair is indicated. P2.
