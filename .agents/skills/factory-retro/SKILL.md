---
name: factory-retro
description: Bounded retrospective over a completed Factory ACT or the current session, from its real evidence; ranks at most three measurable improvements to speed x correctness. Advisory only.
disable-model-invocation: true
license: MIT
---

# Factory Retro

An **explicitly user-invoked** retrospective (`disable-model-invocation: true`).
It reads real Factory evidence and returns a short ranked advisory. It is not an
authority: nothing it recommends is executed, and it does not replace the Factory
Work Ledger, an ACT, or incident response.

Adapted from the upstream `retro` skill (MIT, pinned commit recorded in
`PROVENANCE.md`). This body is an original ClineMM rewrite: the evidence sources
and the output contract are Factory-specific, and every autonomous follow-up step
of the upstream version is removed.

## 1. Admission

The operator names a completed ACT or session, or explicitly asks for a
current-session retrospective. If neither is stated, ask; never guess the subject.

Resolve evidence that is already **read-authorized** for this repository:

- the ACT terminal report / `MANIFEST.md` under `.factory/evidence/<ACT-ID>/` and
  the exact subject it binds (commit, tree, file hashes);
- a committed diagnostic archive, receipt or produced-observation export that the
  ACT itself references;
- existing trace or work-ledger telemetry already on hand.

Prefer a small, concrete panel of files over breadth. Custody rules still bind:
do not collect arbitrary session logs, credential files, private user data,
unrelated workspace evidence, or extra command output merely to fill the report.

When the exact context cannot be recovered, say `unknown` and stop, or report the
bounded observations you do have. Never invent causal attribution, exact cost,
token counts or timings.

## 2. Discriminate

Read the evidence for what it actually establishes, not for what the summary
claims:

- a ledger or ACT terminal success is **not** the same as the engineering result;
- charged rounds are not provider calls; time active is not time waiting;
- an executable exit is not a reported claim;
- a proof is not correspondence with the implementation;
- a live observation is not a source-only one.

Then look for the recurring, fixable patterns: repeated gate omissions, work at
the wrong seam, an unmet toolchain prerequisite, repeated reconnaissance,
effective-but-silent context pointers or steering, an evidence/custody mismatch,
and costly retries.

Separate what is **established** (a reproduced problem, a missing proof or
receipt) from what is a **suggestion** or an **inference**. An expected authority
refusal is a correct outcome — never recommend softening it merely to reduce the
number of approvals.

## 3. Recommend at most three

Zero is a valid result. For each recommendation give:

- **Observation** — the exact evidence pointer (file, hash, receipt field, row);
- **Causal confidence** — established, probable, or speculative;
- **Category** — mechanical gate, navigation, skill clarity, tool economy,
  authority-safe prerequisite, evidence custody, other;
- **Minimal change** — the smallest edit that addresses the cause;
- **Owner / seam** — the existing file, script or check that already owns it;
- **Effort** — small, medium, or large;
- **Acceptance** — a measurable criterion or an executable discriminator that
  would show the improvement landed.

Rank by severity as P0/P1/P2. A mechanical mistake prefers an existing guardrail
repair or a deterministic check over new prose; judgement guidance is for what no
deterministic check can settle. Propose no new infrastructure without evidence,
and convert no residual nit into new work. Never present an unmeasured saving as
a measured one.

## 4. Output

A concise ranked advisory. Emit `NO_CHANGE_RECOMMENDED` when nothing defensible
survives step 2. Link the existing evidence rather than duplicating manifests,
and state plainly what is source-only versus live, and whether operator approval
would be needed to act.

## 5. Boundaries

This skill performs no production edit, creates no ACT, changes no policy,
settles no ledger item, files no issue, ticket or pull request, edits no
instruction file, and makes no branch, commit, push or external publication. If
the operator picks a recommendation, acting on it is separate authority and a
separate ACT — not part of this retrospective. `writing-for-agents` may inform an
approved instruction proposal, but it is not auto-invoked here.
