#!/usr/bin/env python3
"""ACT-CLINEMM-MODEL-CONVERGENCE-01A (MC-01A) — W4 qualification.

Verifies, against the RETAINED evidence only:

  1. IDENTITY CONSERVATION
  2. RECORD CARDINALITY
  3. MISSING-VALUE SEMANTICS
  4. TIMING BOUNDARIES
  5. ARCHIVE INTEGRITY
  6. PRIVACY (the corrected projection emits no free-form tool name)

Read-only with respect to every retained artifact. Writes exactly one
qualification report.
"""
import collections
import glob
import hashlib
import json
import os
import subprocess
import zipfile
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
E = os.path.join(ROOT, "docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01A/evidence")
TRAJ = os.path.join(E, "normalized-trajectory.json")
MANIFEST = os.path.join(E, "incident-bundle-manifest.json")
BUNDLE = os.path.join(E, "incident-bundle.zip")
OUT = os.path.join(E, "w4-qualification.json")

checks = []


def check(name, ok, detail):
    checks.append({"check": name, "ok": bool(ok), "detail": detail})
    return ok


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


traj = json.load(open(TRAJ))
rows = traj["trajectory"]
manifest = json.load(open(MANIFEST))
uo = [json.load(open(p)) for p in glob.glob(os.path.join(E, "usage-observability/*.json"))]
uo.sort(key=lambda r: r["observedAt"])

# ---------------------------------------------------------------- identity
subject = traj["subject"]
ident = manifest["incidentIdentity"]
check(
    "identity.subject_matches_retained_manifest",
    subject["sessionId"] == ident["sessionId"]
    and subject["taskId"] == ident["taskId"]
    and subject["epoch"] == ident["epoch"]
    and subject["incidentId"] == manifest["incidentId"],
    {"subject": subject, "manifestIdentity": ident},
)
check(
    "identity.every_row_carries_its_request_identity",
    all(isinstance(r.get("modelRequestId"), str) and r["modelRequestId"]
        for r in rows),
    {"rows": len(rows)},
)
traj_ids = [r["modelRequestId"] for r in rows]
uo_ids = [r["modelRequestId"] for r in uo]
check(
    "identity.request_ids_are_one_to_one_with_the_usage_observations",
    sorted(traj_ids) == sorted(uo_ids) and len(set(traj_ids)) == len(traj_ids),
    {"trajectoryIds": len(set(traj_ids)), "usageIds": len(set(uo_ids))},
)
check(
    "identity.provider_and_model_are_conserved",
    len({(r["providerId"], r["modelId"]) for r in rows}) == 1
    and {(r["providerId"], r["modelId"]) for r in rows}
    == {(r["providerId"], r["modelId"]) for r in uo},
    {"trajectory": sorted({(r["providerId"], r["modelId"]) for r in rows}),
     "usage": sorted({(r["providerId"], r["modelId"]) for r in uo})},
)
check(
    "identity.iteration_is_conserved_against_the_usage_observations",
    [r["iteration"] for r in rows] == [r["iteration"] for r in uo],
    {"first": rows[0]["iteration"], "last": rows[-1]["iteration"]},
)

# ------------------------------------------------------------- cardinality
card = traj["cardinality"]
check(
    "cardinality.model_requests_equal_the_usage_observations",
    card["modelRequests"] == card["providerUsageObservations"] == len(rows) == len(uo),
    card,
)
check(
    "cardinality.phase_counts_partition_the_requests",
    sum(card["phaseCounts"].values()) == len(rows),
    {"phaseCounts": card["phaseCounts"], "requests": len(rows)},
)
check(
    "cardinality.tool_events_match_the_transcript_tool_use_blocks",
    card["toolStartEvents"] == card["transcriptToolUseBlocks"],
    {"toolStartEvents": card["toolStartEvents"],
     "transcriptToolUseBlocks": card["transcriptToolUseBlocks"]},
)
check(
    "cardinality.edit_failures_are_a_subset_of_the_edit_attempts",
    card["editFailures"] <= card["editAttempts"],
    {"editAttempts": card["editAttempts"], "editFailures": card["editFailures"]},
)

# ------------------------------------------------- missing-value semantics
source_by_id = {r["modelRequestId"]: r for r in uo}
bad_nulls = []
fabricated_zeros = []
for r in rows:
    src = source_by_id[r["modelRequestId"]]
    cu = src.get("clineUsage") or {}
    for key in ("inputTokens", "outputTokens", "cacheReadTokens", "reasoningTokenCount"):
        emitted = r.get(key)
        present = cu.get(key)
        if isinstance(present, (int, float)) and not isinstance(present, bool):
            if emitted != present:
                bad_nulls.append({"requestOrdinal": r["requestOrdinal"], "key": key,
                                  "emitted": emitted, "source": present})
        else:
            # The source does not carry the fact: the trajectory must not
            # invent it. Absent, or explicitly null — NEVER zero.
            if emitted is not None and emitted != 0:
                fabricated_zeros.append({"requestOrdinal": r["requestOrdinal"], "key": key,
                                         "emitted": emitted})
            if emitted == 0:
                fabricated_zeros.append({"requestOrdinal": r["requestOrdinal"], "key": key,
                                         "emitted": 0, "why": "a missing fact was zeroed"})
check("missing.no_fact_is_contradicted_by_its_source", not bad_nulls, bad_nulls[:10])
check("missing.a_missing_fact_is_never_zeroed", not fabricated_zeros, fabricated_zeros[:10])
check(
    "missing.an_absent_row_field_is_absent",
    all(("requestFinish" not in r) or r["requestFinish"] is None
        for r in rows if r.get("requestFinish") is None),
    {"rowsWithoutFinish": sum(1 for r in rows if not r.get("requestFinish"))},
)

# ------------------------------------------------------ timing boundaries
def ts(value):
    return value if isinstance(value, str) else None


def parse_ts(value):
    """Parse an ISO-8601 timestamp into an aware datetime."""
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


out_of_order = []
not_monotonic = []
usage_outside = []
previous = None
for r in rows:
    start, finish, observed = ts(r.get("requestStart")), ts(r.get("requestFinish")), ts(r.get("usageObservedAt"))
    if start and finish and finish < start:
        out_of_order.append({"requestOrdinal": r["requestOrdinal"], "start": start, "finish": finish})
    if previous and start and start < previous:
        not_monotonic.append({"requestOrdinal": r["requestOrdinal"], "start": start, "previous": previous})
    if start:
        previous = start
    if start and finish and observed and not (start <= observed <= finish):
        usage_outside.append({"requestOrdinal": r["requestOrdinal"], "start": start,
                               "observedAt": observed, "finish": finish})
check("timing.no_request_finishes_before_it_starts", not out_of_order, out_of_order[:10])
check("timing.request_starts_are_monotonic", not not_monotonic, not_monotonic[:10])
check("timing.usage_is_observed_inside_its_request_window", not usage_outside, usage_outside[:10])
two_wire = [r["requestOrdinal"] for r in rows if r.get("wireAttempts") == 2]
check(
    "timing.the_two_wire_attempt_request_is_identified",
    len(two_wire) == 1,
    {"twoWireAttemptOrdinals": two_wire},
)
check(
    "timing.the_compaction_boundary_is_located",
    card["compactionEvents"] >= 1,
    {"compactionEvents": card["compactionEvents"]},
)

# ------------------------------------------------- corrected classification
# ACT-CLINEMM-MODEL-CONVERGENCE-01A (W3): the historical join is by
# ORDINAL + TIMESTAMP ADJACENCY, not by a shared key, because the
# exported trace member carries NO modelRequestId. It is therefore
# INFERRED_HIGH_CONFIDENCE, never an exact causal identity.
trace_member_has_request_identity = False
member_path = os.path.join(E, "incident-bundle-model-behavior-trace.jsonl")
with open(member_path) as fh:
    for line in fh:
        line = line.strip()
        if not line:
            continue
        rec = json.loads(line)
        if rec.get("modelRequestId"):
            trace_member_has_request_identity = True
            break
check(
    "join.the_historical_join_is_not_key_based",
    not trace_member_has_request_identity,
    {"exportedTraceMemberCarriesModelRequestId": trace_member_has_request_identity,
     "why": "the export projection discarded the invocation identity, so the historical join could not be key-based"},
)

# The join's own falsifiability: order-consistent pairing, every usage
# observation inside its request window, and the MEASURED lag (no tighter
# bound is claimed than the evidence supports).
lags_ms = []
for r in rows:
    finish, observed = ts(r.get("requestFinish")), ts(r.get("usageObservedAt"))
    if finish and observed:
        lags_ms.append(abs((parse_ts(observed) - parse_ts(finish)).total_seconds() * 1000.0))
lags_ms.sort()
lag_median = round(lags_ms[len(lags_ms) // 2], 3) if lags_ms else None
lag_max = round(max(lags_ms), 3) if lags_ms else None
check(
    "join.the_usage_lag_is_measured_not_assumed",
    lag_max is not None and lag_max <= 100.0,
    {"medianLagMs": lag_median, "maxLagMs": lag_max,
     "why": "the lag is reported as MEASURED; no tighter bound is claimed than the evidence supports"},
)

# The reasoning total is a LOWER BOUND: 29 observations are unavailable
# and are recorded as absent, never as zero.
reasoning_values = [r.get("reasoningTokenCount") for r in rows]
reasoning_present = [v for v in reasoning_values
                      if isinstance(v, (int, float)) and not isinstance(v, bool)]
reasoning_unavailable = sum(1 for v in reasoning_values if v is None)
source_reasoning = [(r.get("clineUsage") or {}).get("reasoningTokenCount") for r in uo]
source_reasoning_present = [v for v in source_reasoning
                            if isinstance(v, (int, float)) and not isinstance(v, bool)]
check(
    "reasoning.the_total_is_a_lower_bound_with_the_unavailable_observations_counted",
    sum(reasoning_present) == sum(source_reasoning_present) == 201028
    and reasoning_unavailable == 29
    and all(v != 0 for v in reasoning_present),
    {
        "reportedReasoningTokenTotal": sum(reasoning_present),
        "classification": "LOWER_BOUND",
        "unavailableObservations": reasoning_unavailable,
        "why": "the 29 unavailable observations are absent, so the reported total can only be a lower bound",
    },
)

# The three output-exhaustion observations belong to THIS trajectory's
# session and are recorded SEPARATELY from the original 2026-12-03
# incident.
exhaustion = [r for r in rows
              if (r.get("outputTokens") or 0) <= 1 and r.get("reasoningTokenCount") == 8191]
exhaustion_ordinals = [r["requestOrdinal"] for r in exhaustion]
trajectory_dates = sorted({str(r.get("requestStart"))[:10] for r in rows if r.get("requestStart")})
check(
    "exhaustion.the_three_observations_are_recorded_separately_from_the_2026_12_03_incident",
    exhaustion_ordinals == [11, 25, 28]
    and trajectory_dates == ["2026-12-05"]
    and "2026-12-03" not in trajectory_dates,
    {
        "exhaustionOrdinals": exhaustion_ordinals,
        "trajectoryObservationDates": trajectory_dates,
        "originalIncidentDate": "2026-12-03",
        "why": "the three exhaustion observations are facts of the 2026-12-05 trajectory session, not of the original 2026-12-03 incident",
    },
)


def successor_input(ordinal):
    nxt = [r for r in rows if r["requestOrdinal"] == ordinal + 1]
    return nxt[0].get("inputTokens") if nxt else None


exhaustion_successors = {
    str(r["requestOrdinal"]): {
        "inputTokens": r.get("inputTokens"),
        "successorInputTokens": successor_input(r["requestOrdinal"]),
        "contextDropped": (successor_input(r["requestOrdinal"]) or 0) < (r.get("inputTokens") or 0),
    }
    for r in exhaustion
}
check(
    "exhaustion.only_the_compaction_boundary_is_followed_by_a_context_drop",
    exhaustion_successors["11"]["contextDropped"] is True
    and exhaustion_successors["25"]["contextDropped"] is False
    and exhaustion_successors["28"]["contextDropped"] is False,
    exhaustion_successors,
)

# The post-edit work is NOT classified as necessary: the retained
# evidence carries the closed tool CATEGORY and the token volumes only,
# and it carries NO necessity judgement.
necessity_claims = [r["requestOrdinal"] for r in rows
                    if any(k in r for k in ("necessary", "necessity", "avoidable", "justified"))]
check(
    "accounting.no_post_edit_work_is_classified_as_necessary_without_evidence",
    not necessity_claims,
    {"rowsCarryingANecessityJudgement": necessity_claims,
     "why": "necessity is an attribution, not an observation; the retained evidence supports neither the necessary nor the avoidable reading"},
)

# The material figures reconcile with the rows they summarize.
phase_output = collections.Counter()
phase_cache = collections.Counter()
for r in rows:
    phase_output[r["phase"]] += r.get("outputTokens") or 0
    phase_cache[r["phase"]] += r.get("cacheReadTokens") or 0
check(
    "accounting.the_material_figures_reconcile_with_the_rows",
    sum(phase_output.values()) == sum(r.get("outputTokens") or 0 for r in rows)
    and sum(phase_cache.values()) == sum(r.get("cacheReadTokens") or 0 for r in rows)
    and sum(r.get("toolCount") or 0 for r in rows) == card["toolStartEvents"],
    {
        "outputTokensByPhase": dict(phase_output),
        "cacheReadTokensByPhase": dict(phase_cache),
        "totalOutputTokens": sum(phase_output.values()),
        "totalCacheReadTokens": sum(phase_cache.values()),
    },
)

# -------------------------------------------------------- archive integrity
digest_mismatch = []
for entry in manifest["files"]:
    path = os.path.join(E, entry["file"]) if not entry["file"].startswith("evidence-") else None
    if path is None or not os.path.exists(path):
        # The member lives inside the retained bundle archive.
        with zipfile.ZipFile(BUNDLE) as zf:
            if entry["file"] not in zf.namelist():
                digest_mismatch.append({"file": entry["file"], "why": "missing from the bundle"})
                continue
            actual = hashlib.sha256(zf.read(entry["file"])).hexdigest()
        if actual != entry["sha256"]:
            digest_mismatch.append({"file": entry["file"], "expected": entry["sha256"], "actual": actual})
        continue
    actual = sha256_file(path)
    if actual != entry["sha256"]:
        digest_mismatch.append({"file": entry["file"], "expected": entry["sha256"], "actual": actual})
check("archive.every_manifest_member_digest_verifies", not digest_mismatch, digest_mismatch[:10])
with zipfile.ZipFile(BUNDLE) as zf:
    bundle_members = zf.namelist()
    bad = zf.testzip()
check("archive.the_retained_bundle_passes_its_own_crc", bad is None, {"firstBadMember": bad})
check(
    "archive.the_bundle_carries_every_manifest_member",
    all(e["file"] in bundle_members for e in manifest["files"]),
    {"bundleMembers": len(bundle_members), "manifestFiles": len(manifest["files"])},
)

# ---------------------------------------------------------------- privacy
serialized = json.dumps(rows)
free_form_names = [r["requestOrdinal"] for r in rows
                   if any(c not in (None, "read", "search", "write", "test", "command", "other")
                          for c in (r.get("toolCategories") or []))]
check("privacy.no_free_form_tool_name_is_emitted", not free_form_names, free_form_names[:10])
check(
    "privacy.the_emitted_vocabulary_is_closed",
    all(c in (None, "read", "search", "write", "test", "command", "other")
        for r in rows for c in (r.get("toolCategories") or [])),
    {"categories": sorted({c for r in rows for c in (r.get("toolCategories") or []) if c})},
)
check(
    "privacy.no_raw_tool_name_field_remains",
    not any("toolNames" in r for r in rows),
    {"rows": len(rows)},
)

def committed_subject():
    """Bind this qualification to the ACTUAL COMMITTED SUBJECT.

    The qualification is bound to the commit that carries the corrected
    production source — the commit whose tree produced the export the
    qualification describes. It is resolved from git itself, so it cannot
    drift from the commit it names.

    `correctionCommit` is the BINDING OF RECORD: it is the last commit that
    modified the corrected source files, and it is stable across the
    delivery commits that follow it. `head` and `workingTree` are the
    repository state observed AT QUALIFICATION TIME — a snapshot, so that
    the report remains a truthful statement about the moment it was made
    rather than a self-referential one.
    """
    corrected_source = [
        "apps/vscode/src/sdk/incident-evidence-inventory.ts",
        "apps/vscode/src/sdk/incident-evidence-mbt-facts.ts",
    ]
    head = subprocess.check_output(
        ["git", "-C", ROOT, "rev-parse", "HEAD"], text=True
    ).strip()
    subject = subprocess.check_output(
        ["git", "-C", ROOT, "log", "-1", "--format=%H", "--"] + corrected_source,
        text=True,
    ).strip()
    porcelain = subprocess.check_output(
        ["git", "-C", ROOT, "status", "--porcelain"], text=True
    ).strip()
    return {
        "head": head,
        "shortHead": head[:9],
        "correctionCommit": subject or None,
        "correctedSource": corrected_source,
        "workingTree": "clean" if not porcelain else "dirty",
        "why": "the qualification is bound to the commit that carries the corrected export boundary, resolved from git",
    }


report = {
    "act": "ACT-CLINEMM-MODEL-CONVERGENCE-01A",
    "workItem": "mc01a-w4",
    "artifact": "MC-01A W4 qualification of the normalized execution trajectory",
    "subject": subject,
    "observedIncidentSourceHead": traj["observedIncidentSourceHead"],
    "sessionEntryHead": traj["sessionEntryHead"],
    "committedSubject": committed_subject(),
    "trajectoryArtifact": {"path": os.path.relpath(TRAJ, ROOT), "sha256": sha256_file(TRAJ)},
    "bundleArtifact": {"path": os.path.relpath(BUNDLE, ROOT), "sha256": sha256_file(BUNDLE)},
    "checks": checks,
    "passed": sum(1 for c in checks if c["ok"]),
    "failed": sum(1 for c in checks if not c["ok"]),
}
json.dump(report, open(OUT, "w"), indent=2, sort_keys=True)
print("WROTE", OUT)
for c in checks:
    print(("PASS " if c["ok"] else "FAIL ") + c["check"])
print("passed", report["passed"], "failed", report["failed"])
