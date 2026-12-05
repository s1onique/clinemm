"""Build the W4 trial manifest + comparative summary from the trial records.

The manifest is DERIVED from the recorded trial JSON, never hand-written, so it
cannot drift from the evidence it summarises.
"""

import glob
import hashlib
import json
import os

ROOT = ".factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W4"
VALID = os.path.join(ROOT, "trials")
INVALID = os.path.join(ROOT, "invalid-wl-b-v1")

TREATMENTS = ("incumbent", "reduced-cognitive-scaffold")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def collect(base, valid):
    trials = []
    for record_path in sorted(glob.glob(os.path.join(base, "*", "trial-record.json"))):
        record = json.load(open(record_path))
        grader = record.get("graderResult") or {}
        usage = (record.get("usage") or {}).get("usage") or {}
        trial_dir = os.path.dirname(record_path)
        prompt_path = os.path.join(trial_dir, ".system-prompt.used.txt")
        accepted = grader.get("accepted")
        if accepted is True:
            terminal = "VERIFIED_SUCCESS"
        elif accepted is False:
            terminal = "VERIFIED_FAILURE"
        else:
            terminal = "HARNESS_FAILURE"
        trials.append(
            {
                "trialId": os.path.basename(trial_dir),
                "workload": record["workload"],
                "treatment": record["treatment"],
                "repetition": record["repetition"],
                "valid": valid,
                "terminalResult": terminal,
                "finishReason": record.get("finishReason"),
                "iterations": record.get("iterations"),
                "accepted": accepted,
                "graderChecks": grader.get("checks"),
                "elapsedMs": record["elapsedMs"],
                "toolCallCount": record["toolCallCount"],
                "toolCalls": record["toolCalls"],
                "usage": {
                    "inputTokens": usage.get("inputTokens"),
                    "outputTokens": usage.get("outputTokens"),
                    "cacheReadTokens": usage.get("cacheReadTokens"),
                    "cacheWriteTokens": usage.get("cacheWriteTokens"),
                    "totalCost": usage.get("totalCost"),
                },
                "harness": {
                    "path": "sdk/packages/core/scripts/scaffold-ablation-pilot.ts",
                    "sha256": sha256("sdk/packages/core/scripts/scaffold-ablation-pilot.ts"),
                },
                "grader": {"path": f"{ROOT}/grader.ts", "sha256": sha256(f"{ROOT}/grader.ts")},
                "modelVisiblePrompt": {
                    "path": os.path.relpath(prompt_path),
                    "sha256": sha256(prompt_path),
                    "bytes": os.path.getsize(prompt_path),
                },
                "trialRecord": {
                    "path": os.path.relpath(record_path),
                    "sha256": sha256(record_path),
                    "bytes": os.path.getsize(record_path),
                },
                "artifactPath": os.path.relpath(trial_dir),
            }
        )
    return trials


valid_trials = collect(VALID, True)
invalid_trials = collect(INVALID, False)


def arm_stats(trials, treatment, workload=None):
    subset = [
        t
        for t in trials
        if t["treatment"] == treatment and (workload is None or t["workload"] == workload)
    ]
    if not subset:
        return None
    successes = sum(1 for t in subset if t["terminalResult"] == "VERIFIED_SUCCESS")
    total_elapsed = sum(t["elapsedMs"] for t in subset)
    return {
        "trials": len(subset),
        "verifiedSuccesses": successes,
        "verifiedSuccessRate": round(successes / len(subset), 4),
        "totalElapsedMs": total_elapsed,
        "totalElapsedHours": round(total_elapsed / 3_600_000, 6),
        "verifiedThroughputPerHour": round(successes / (total_elapsed / 3_600_000), 2),
        "meanElapsedMs": round(total_elapsed / len(subset)),
        "meanToolCalls": round(sum(t["toolCallCount"] for t in subset) / len(subset), 2),
        "meanIterations": round(sum(t["iterations"] or 0 for t in subset) / len(subset), 2),
        "meanCost": round(sum(t["usage"]["totalCost"] or 0 for t in subset) / len(subset), 6),
        "totalCost": round(sum(t["usage"]["totalCost"] or 0 for t in subset), 6),
        "totalInputTokens": sum(t["usage"]["inputTokens"] or 0 for t in subset),
        "totalOutputTokens": sum(t["usage"]["outputTokens"] or 0 for t in subset),
    }


arms = {t: arm_stats(valid_trials, t) for t in TREATMENTS}
per_workload = {
    workload: {t: arm_stats(valid_trials, t, workload) for t in TREATMENTS}
    for workload in ("wl-a", "wl-b")
}


def overhead(inc, red):
    """incumbent_overhead = (incumbent_time - reduced_time) / reduced_time."""
    if not inc or not red or red["totalElapsedMs"] == 0:
        return None
    return round((inc["totalElapsedMs"] - red["totalElapsedMs"]) / red["totalElapsedMs"], 4)


comparisons = {
    "overall": {
        "incumbent_overhead_elapsed": overhead(arms["incumbent"], arms["reduced-cognitive-scaffold"]),
        "note": "Positive means the incumbent arm took longer in aggregate than the reduced arm.",
    },
    "perWorkload": {
        workload: {
            "incumbent_overhead_elapsed": overhead(
                per_workload[workload]["incumbent"],
                per_workload[workload]["reduced-cognitive-scaffold"],
            )
        }
        for workload in per_workload
    },
    "denominatorNote": "No ratio is computed with a zero denominator; every denominator here is a positive elapsed time.",
}


manifest = {
    "act": "ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01",
    "artifact": "W4 bounded matched ablation pilot — trial manifest and comparative summary",
    "evidenceClass": "LIVE_MODEL_TRIAL_ON_SYNTHETIC_DERIVED_WORKLOAD",
    "evidenceClassNote": "LIVE model-backed trials against SYNTHETIC_REAL fixtures. This is NOT live production qualification.",
    "matrix": {
        "workloads": 2,
        "treatments": 2,
        "repetitions": 2,
        "models": 1,
        "plannedTrials": 8,
        "executedValidTrials": len(valid_trials),
        "invalidTrialsPreserved": len(invalid_trials),
    },
    "model": {
        "providerId": "openrouter",
        "modelIdRequested": "minimax/minimax-m2.7",
        "modelIdReturned": "UNAVAILABLE_FROM_TRACE",
        "reasoningEffort": "provider default (not overridden by the harness)",
        "contextLimit": "UNAVAILABLE_FROM_TRACE",
        "outputLimit": "UNAVAILABLE_FROM_TRACE",
        "samplingParameters": "provider default (not overridden by the harness)",
        "credentialHandling": "The operator's already-authorized OpenRouter credential was read at runtime from the local provider settings and passed to the session config. It was never written to any output artefact.",
    },
    "controls": {
        "heldConstant": [
            "harness source",
            "model and provider configuration",
            "workload and starting repository state (fresh copy per trial)",
            "tool set and tool schemas",
            "authorization (auto-approval inside the isolated fixture only)",
            "task requirements (TASK.md)",
            "acceptance conditions (the independent grader)",
            "resource limits (maxIterations 14, 20-minute per-trial timeout)",
            "external environment (same host, same route)",
        ],
        "independentVariable": "the presence of the Act-mode execution-transition clause family in the system prompt",
    },
    "arms": arms,
    "perWorkload": per_workload,
    "comparisons": comparisons,
    "validTrials": valid_trials,
    "invalidTrials": invalid_trials,
    "invalidTrialsReason": "The first WL-B arm ran against a fixture whose stated defect was NOT present in the code (the effective TTL was exactly 30 minutes) and whose source comments DISCLOSED the intended cause. The grader verdict was therefore not justified by the fixture and the answer was leaked. Those four trials are INVALID_EXPERIMENT: they are preserved and reported, and they are NOT pooled with the valid matrix.",
    "statisticalCaveat": "n=4 valid trials per arm, one model, two repetitions. These are DESCRIPTIVE feasibility-pilot numbers. No statistical significance is claimed and no population-level conclusion is drawn.",
}

out = os.path.join(ROOT, "trial-manifest.json")
with open(out, "w") as handle:
    json.dump(manifest, handle, indent=2)
    handle.write("\n")
print(json.dumps({"arms": arms, "comparisons": comparisons}, indent=2))
print("written:", out)
