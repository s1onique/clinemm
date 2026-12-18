# Terminal report

ACT_ID  ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1
PARENT  ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1

DISPOSITION  D1 CONTAINMENT_RECOVERY_EVIDENCE_FIX_FORWARD_SOURCE_QUALIFIED
  (a local exporter-qualification disposition only)
PARENT_RUNTIME_CAUSAL_DISPOSITION = D4_CAPTURE_INSUFFICIENT
LIVE_QUALIFICATION = PENDING

## What was corrected
- P1-A: same-boundary blocking-membership provenance. KNOWN_COMPLETE now requires ONE
  authority evaluation that supplied BOTH count and identity set; cross-boundary /
  boundary-less incidents degrade to PARTIAL/UNKNOWN. Summary, coverage and provenance
  share ONE classifier (no second divergent cardinality classifier).
- P1-B: reconciliation acquisition availability. Six distinct states travel on the incident
  and into the archive manifest; a throwing acquisition is never an empty capture; ring-global
  eviction yields subjectLoss UNKNOWN, never invented exact loss; generation is recorded.
- P1-C: per-blocker causal capsule rather than the 16-newest source quota (deterministic,
  bounded, stable tie-breaks; foreign-session rows demoted to context; omitted blocker
  identities and membership reported; unknown membership preserved).
- Two real gaps found by the witnesses and fixed: FIFO ring eviction not counted; foreign
  session row outranking subject rows in the capsule.
- No authority / policy / budget change; MAX_INCIDENT_BYTES unchanged; additive diagnostic
  archive metadata only, compatible readers.

## Evidence class
- Source + deterministic synthetic witnesses + ablations. No live incident data, no live
  model behaviour, no live containment hold. The parent live incident
  manual-incident-mxswzf0z-1-11cnke was NOT re-analyzed; candidate job remains INFERRED.

## Gates
- PASS: C1-C1 witness 17/17; C1 crlec01 13/13; AICE01/IEEF01/IEBC01 120/120 (9 files);
  containment incumbents 61/61 (4 files); repository hygiene 19565 paths 0 fixtures;
  extension typecheck. See 05-gates-and-baseline.md and raw/.
- NOT CLAIMED: Biome lint (node unavailable); C4.C07 Dafny bridge (parent limitation,
  unchanged, not waived). Parent baseline defects preserved, not re-classified.

## Operator-only handoff
- Delivery: SOURCE ONLY. No VSIX built/packaged/installed; no GUI dogfood; no live qualification.
- Canonical operator entry point for packaging: the repository's extension packaging procedure
  (see the publish-extension skill / package scripts) from the committed source identity.
- Remaining evidence gaps for the operator to bind and capture:
  (1) actual artifact path, installed version, size and SHA-256, and the installed runtime
      build/profile that contains this source;
  (2) a real qualifying containment hold/recovery incident captured through ordinary dogfood
      usage, with the archive SHA-256 and build identity bound;
  (3) the receipt-decision / consumption discriminator (EXPLICIT_GAP in
      04-telemetry-sufficiency-map.md) — currently no bounded hook at the receipt authority
      boundary; a future ACT may add it if live evidence requires it.
- Do not deliberately induce uncontrolled external process failures.
- Legitimate surviving containment is a valid hold; runtime investigation is a separate
  evidence-driven step.
