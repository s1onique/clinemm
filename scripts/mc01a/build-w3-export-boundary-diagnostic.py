#!/usr/bin/env python3
"""ACT-CLINEMM-MODEL-CONVERGENCE-01A (W3) — the exact-head export-boundary diagnostic.

Reads the REAL retained evidence (the upstream recorder trace and the
historical incident ZIP member) and records WHERE the model-behavior-trace
payload was lost, at the exact source head.

Read-only with respect to every retained artifact.
"""
import collections
import hashlib
import json
import os
import subprocess
import zipfile

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
UPSTREAM = os.path.expanduser(
    "~/.vscodium-clinemm/user-data/User/globalStorage/s1onique.clinemm/model-behavior-trace.jsonl"
)
ZIP = os.environ.get(
    "MC01A_INCIDENT_ZIP",
    os.path.expanduser("~/Downloads/clinemm-incident-manual-incident-mxa2l3z0-1-3cux01.zip"),
)
OUT = os.path.join(REPO, "docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01A/evidence/w3-export-boundary-diagnostic.json")


def head():
    return subprocess.check_output(["git", "-C", REPO, "rev-parse", "HEAD"], text=True).strip()


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def upstream_stats():
    if not os.path.exists(UPSTREAM):
        return None
    keys = collections.Counter()
    events = collections.Counter()
    records = 0
    populated = 0
    with open(UPSTREAM, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            records += 1
            events[str(rec.get("event"))] += 1
            payload = rec.get("payload") or {}
            if payload:
                populated += 1
            for key in payload:
                keys[key] += 1
    return {
        "path": UPSTREAM,
        "sha256": sha256_file(UPSTREAM),
        "recordCount": records,
        "recordsWithPayload": populated,
        "distinctPayloadKeys": len(keys),
        "payloadKeyOccurrences": dict(keys.most_common()),
        "eventCounts": dict(events.most_common()),
    }


def exported_stats():
    if not os.path.exists(ZIP):
        return None
    with zipfile.ZipFile(ZIP) as zf:
        member = "evidence-model-behavior-trace.jsonl"
        if member not in zf.namelist():
            return None
        raw = zf.read(member).decode("utf-8")
    keys = collections.Counter()
    events = collections.Counter()
    records = 0
    empty = 0
    for line in raw.splitlines():
        if not line.strip():
            continue
        rec = json.loads(line)
        records += 1
        events[str(rec.get("event"))] += 1
        payload = rec.get("payload") or {}
        if not payload:
            empty += 1
        for key in payload:
            keys[key] += 1
    return {
        "zip": ZIP,
        "zipSha256": sha256_file(ZIP),
        "member": member,
        "memberSha256": hashlib.sha256(raw.encode("utf-8")).hexdigest(),
        "recordCount": records,
        "recordsWithEmptyPayload": empty,
        "distinctPayloadKeys": len(keys),
        "payloadKeyOccurrences": dict(keys.most_common()),
        "eventCounts": dict(events.most_common()),
    }


up = upstream_stats()
ex = exported_stats()
kept = set((ex or {}).get("payloadKeyOccurrences", {}).keys())
dropped = sorted(set((up or {}).get("payloadKeyOccurrences", {}).keys()) - kept)

artifact = {
    "act": "ACT-CLINEMM-MODEL-CONVERGENCE-01A",
    "workItem": "mc01a-w3",
    "purpose": "the exact-head diagnosis of where the model-behavior-trace payload was lost",
    "sourceHead": head(),
    "incident": "manual-incident-mxa2l3z0-1-3cux01",
    "taskId": "1796452877387_95ljn",
    "epoch": 2,
    "lossBoundary": {
        "stage": "export_projection",
        "site": "apps/vscode/src/sdk/incident-evidence-inventory.ts",
        "preCorrectionExpression": "numericFacts(r.payload, MBT_NUMERIC_FACT_KEYS)",
        "preCorrectionAllowlistSize": 7,
        "notResponsible": [
            "producer (sdk/packages/agents/src/agent-runtime.ts)",
            "recorder (sdk/packages/shared/src/runtime/model-behavior-trace.ts)",
            "payload sanitizer (sanitizePayload)",
            "incident selection (matchesSubjectBySession)",
            "privacy projection (incident-evidence-privacy.ts)",
            "ZIP writer (automatic-incident-export.ts)",
        ],
    },
    "upstreamRetainedTrace": up,
    "historicalExportedMember": ex,
    "payloadKeysPresentUpstreamButAbsentFromExport": dropped,
    "correction": {
        "module": "apps/vscode/src/sdk/incident-evidence-mbt-facts.ts",
        "entryPoint": "projectMbtPayload(payload)",
        "rules": [
            "numeric/boolean facts on an explicit allowlist",
            "string facts only from a closed vocabulary",
            "opaque identities only on a declared structural shape",
            "free-form tool names never copied; the SDK's closed tool category is copied instead",
            "arrays and objects never copied",
            "absent facts stay absent",
        ],
        "witness": "apps/vscode/src/sdk/__tests__/mc01a-w3-export-boundary-correction.test.ts",
        "redWitness": "apps/vscode/src/sdk/__tests__/mc01a-w1-loss-boundary-probe.test.ts",
    },
}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as fh:
    json.dump(artifact, fh, indent=2, sort_keys=True)
    fh.write("\n")
print("WROTE", OUT)
print("head", artifact["sourceHead"])
print("upstream distinct payload keys:", (up or {}).get("distinctPayloadKeys"))
print("exported distinct payload keys:", (ex or {}).get("distinctPayloadKeys"))
print("dropped key count:", len(dropped))
