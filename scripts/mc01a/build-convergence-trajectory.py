#!/usr/bin/env python3
"""
ACT-CLINEMM-MODEL-CONVERGENCE-01A (MC-01A) — W2/W4 trajectory builder.

Builds the privacy-preserving NORMALIZED EXECUTION TRAJECTORY for the
retained incident, correlating:

  * the 137 model requests      (exported model-behavior trace)
  * the 137 provider usage observations (retained usage-observability files)
  * the 142 tool executions     (exported trace + the retained transcript's
                                  tool_use identities, joined by ordinal)

It NEVER emits a prompt, a model response, a reasoning block, a command
body, a file path or a file content: only counts, durations, token
numbers, provider/model identities and the CLOSED tool CATEGORY.

ACT-CLINEMM-MODEL-CONVERGENCE-01A (W4): the earlier revision of this
artifact emitted raw tool NAMES. A tool name is free-form text chosen by
whoever registered the tool, so under the privacy projection established
in W3 it is NOT emitted; the SDK's own NAME-ONLY classifier
(`categorizeTraceTool`) produces the closed category instead.
"""
import json, glob, collections, os, hashlib, sys, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def tool_categories(names):
    """The SDK's OWN name-only classifier, applied in ONE batch.

    The classifier is NOT re-implemented here: the shared package is asked
    for the category, so the artifact and the production export can never
    disagree about what a tool name means.
    """
    distinct = sorted({n for n in names if isinstance(n, str) and n})
    if not distinct:
        return {}
    script = (
        "const s=require(process.argv[1]);"
        "const names=JSON.parse(process.argv[2]);"
        "console.log(JSON.stringify(names.map(n=>s.categorizeTraceTool(n))))"
    )
    out = subprocess.check_output(
        ["node", "-e", script,
         os.path.join(ROOT, "sdk/packages/shared/dist/index.js"),
         json.dumps(distinct)],
        text=True,
    )
    return dict(zip(distinct, json.loads(out)))

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
E = os.path.join(ROOT, "docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01A/evidence")
# The transcript is NOT retained evidence: it lives outside the evidence
# directory, so it is resolved from the environment (or from the host's
# default data directory) rather than hard-coded to one machine's path.
TRANSCRIPT = os.environ.get(
    "MC01A_TRANSCRIPT",
    os.path.expanduser(
        "~/.vscodium-clinemm/cline-data/sessions/1796452877387_95ljn/"
        "1796452877387_95ljn.messages.json"
    ),
)

def jnum(d, k):
    v = (d or {}).get(k)
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None

recs = [json.loads(l) for l in open(os.path.join(E, "incident-bundle-model-behavior-trace.jsonl")) if l.strip()]
recs.sort(key=lambda r: r["seq"])
uo = [json.load(open(p)) for p in glob.glob(os.path.join(E, "usage-observability/*.json"))]
uo.sort(key=lambda r: r["observedAt"])

tool_use = []
for m in json.load(open(TRANSCRIPT))["messages"]:
    for c in (m.get("content") or []):
        if isinstance(c, dict) and c.get("type") == "tool_use":
            tool_use.append({"name": c.get("name"), "id": c.get("id")})

starts = [r for r in recs if r["event"] == "model_request_start"]
fin = [r for r in recs if r["event"] == "model_request_finish"]
wire = [r for r in recs if r["event"] == "model_wire_reasoning"]
tstart = [r for r in recs if r["event"] == "tool_start"]
edits = [r for r in recs if r["event"] == "edit_attempt"]
fails = [r for r in recs if r["event"] == "edit_failure"]
comp = [r for r in recs if r["event"] in ("compaction_diagnostics", "compaction_completed")]

def ordinal_of(seq):
    o = None
    for i, r in enumerate(starts):
        if r["seq"] <= seq:
            o = i
        else:
            break
    return o

tool_name = {tstart[k]["seq"]: (tool_use[k]["name"] if k < len(tool_use) else None)
             for k in range(len(tstart))}

CAT = tool_categories([t.get("name") for t in tool_use])

first_edit = min(r["seq"] for r in edits)
last_edit = max(r["seq"] for r in edits)

rows = []
for i, r in enumerate(starts):
    u = uo[i]
    cu = u.get("clineUsage") or {}
    f = fin[i] if i < len(fin) else None
    w = [x for x in wire if ordinal_of(x["seq"]) == i]
    tools = [tool_name.get(x["seq"]) for x in tstart if ordinal_of(x["seq"]) == i]
    ed = [x["seq"] for x in edits if ordinal_of(x["seq"]) == i]
    fl = [x["seq"] for x in fails if ordinal_of(x["seq"]) == i]
    rows.append({
        "requestOrdinal": i,
        "modelRequestId": u.get("modelRequestId"),
        "iteration": u.get("iteration"),
        "providerId": u.get("providerId"),
        "modelId": u.get("modelId"),
        "requestStart": r["timestamp"],
        "requestFinish": f["timestamp"] if f else None,
        "usageObservedAt": u.get("observedAt"),
        "wireAttempts": len(w),
        "usageScope": u.get("usageScope"),
        "observedAttemptCount": u.get("observedAttemptCount"),
        "inputTokens": jnum(cu, "inputTokens"),
        "outputTokens": jnum(cu, "outputTokens"),
        "cacheReadTokens": jnum(cu, "cacheReadTokens"),
        "reasoningTokenCount": jnum(cu, "reasoningTokenCount"),
        "toolCount": len(tools),
        "toolCategories": [CAT.get(n) for n in tools],
        "editAttempts": len(ed),
        "editFailures": len(fl),
        "phase": ("pre_first_edit" if r["seq"] < first_edit
                  else ("post_final_edit" if r["seq"] > last_edit else "edit_phase")),
    })

out = {
    "schemaVersion": 1,
    "artifact": "MC-01A normalized execution trajectory (privacy-preserving)",
    "subject": {"incidentId": "manual-incident-mxa2l3z0-1-3cux01",
                "taskId": "1796452877387_95ljn", "sessionId": "1796452877387_95ljn", "epoch": 2},
    "observedIncidentSourceHead": "6cac6db7567994a63369004fbc9666b1009131a3",
    "sessionEntryHead": "46bd2ef2eb2b4e5c4cfe590780b97bd64c306b55",
    "privacy": {"emitted": ["counts", "durations", "token numbers", "provider/model identity",
                            "request identity", "tool CATEGORY (closed, SDK-classified)"],
                "neverEmitted": ["prompts", "model responses", "reasoning content", "command bodies",
                                 "file paths", "file contents", "secrets"]},
    "cardinality": {
        "modelRequests": len(rows),
        "providerUsageObservations": len(uo),
        "toolStartEvents": len(tstart),
        "transcriptToolUseBlocks": len(tool_use),
        "editAttempts": len(edits),
        "editFailures": len(fails),
        "compactionEvents": len(comp),
        "phaseCounts": dict(collections.Counter(x["phase"] for x in rows)),
    },
    "trajectory": rows,
}
dest = os.path.join(E, "normalized-trajectory.json")
json.dump(out, open(dest, "w"), indent=1)
print("wrote", dest)
print(json.dumps(out["cardinality"], indent=1))
print("two-wire request ordinals:", [r["requestOrdinal"] for r in rows if r["wireAttempts"] == 2])
print("edit-failure ordinals:", [(r["requestOrdinal"], r["editFailures"]) for r in rows if r["editFailures"]])
print("compaction request ordinals:", [ordinal_of(c["seq"]) for c in comp])
