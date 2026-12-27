#!/usr/bin/env python3
"""W4 strict executable correspondence comparator (additive successor; frozen comparator untouched).

Enforces a CLOSED per-key schema, strict unique keys per invocation, ONE invocation identity per
side, no malformed rows, no cross-run merges / latest-run-wins, explicit exclusion classes
(MODEL_ONLY, historical direct-only discriminators) that can never satisfy direct coverage, and
independent recomputation of the applicable model equivalence over the observed rows.

Usage:
  correspondence_compare.py --w1 ROWS --w2 ROWS --oracle TXT --scope full|manager|approval \
      --out RECEIPT [--controls]
"""
import argparse
import json
import sys
from pathlib import Path

DIRECT_MANAGER = [
    "M01_OWNER_PROPAGATION",
    "M02_RETAINED_CONTENT",
    "M03_FOREIGN_FIRST",
    "M04_RIGHTFUL_RECEIPT",
    "M05_ABSENT_RECEIPT",
    "M05_MISSING_OWNER_PROVENANCE",
    "M06_REPEAT_STATUS",
]
DIRECT_APPROVAL = [
    "A01_ASK_PENDING",
    "A02_DENIED",
    "A03_FOREIGN_STALE_MISMATCH",
    "A04_APPROVED_RECEIVING_SEAM",
    "A04_BLOCKED_PREREQUISITE",
    "A06_CONSERVATION",
]
MODEL_ONLY = ["A05_NATIVE_COMPOSED_ARTIFACT"]
CONTEXT_KEYS = ["M03_M04_SAME_RECEIPT_CONTINUATION", "Q2_FROZEN_DUPLICATE_REJECTION", "Q2_MIXED_INVOCATION_REJECTION"]
HISTORICAL_EXCLUDED = {"DQ1_OWNER_PROVENANCE", "DQ2_EMPTY_PAYLOAD", "DQ3_RECEIPT_CONSUMED_BEFORE_FOREIGN"}


def _b(v):
    return "true" if bool(v) else "false"


def _s(v):
    return str(v)


def _nonempty(v):
    return _b(isinstance(v, str) and len(v) > 0)


BINDINGS = {}
BINDINGS["M01_OWNER_PROPAGATION"] = {
    "owner": lambda r: "present" if (isinstance(r.get("propagatedOwnerSessionId"), str) and r["propagatedOwnerSessionId"]) else "absent",
    "ownerJoin": lambda r: "matched" if r.get("lawfulConsumeKind") == "resolved" else "refused",
    "duplicateReapprove": lambda r: "false" if r.get("wrongTaskConsumeKind") == "owner_mismatch" else "true",
}
BINDINGS["M02_RETAINED_CONTENT"] = {
    "aPreEvictionStdoutNonempty": lambda r: _nonempty(r.get("aPreEvictionStdout")),
    "retainedAfterCapCount": lambda r: _s(r.get("retainedAfterCapCount")),
    "evictedCount": lambda r: _s(r.get("evictedCount")),
    "oldestEvicted": lambda r: _b(r.get("aEvictedAfterB") is True),
}
BINDINGS["M03_FOREIGN_FIRST"] = {
    "receiptPresent": lambda r: _b(r.get("receiptPresentBeforeForeign")),
    "decision": lambda r: "refused_foreign" if r.get("foreignToolOk") is False else "not_refused",
    "consumedByForeign": lambda r: _b(r.get("receiptsAfterForeign") != r.get("receiptsBeforeForeign")),
    "starts": lambda r: _s((r.get("launchesAfterForeign", 0)) - (r.get("launchesBeforeForeign", 0))),
}
BINDINGS["M04_RIGHTFUL_RECEIPT"] = {
    "receiptPresent": lambda r: _b(r.get("receiptPresentBeforeOwnerRead")),
    "decision": lambda r: _s(r.get("observation")),
    "consumed": lambda r: _b(r.get("receiptsAfterOwnerRead") == (r.get("receiptsBeforeOwnerRead", -9) - 1)),
    "payloadEmpty": lambda r: _b(r.get("stdout") == "" and r.get("stderr") == ""),
    "outputRetained": lambda r: _b(r.get("outputRetained")),
    "fabricated": lambda r: _b(not (r.get("stdout") == "" and r.get("stderr") == "")),
    "starts": lambda r: _s((r.get("launchesAfterOwnerRead", 0)) - (r.get("launchesBeforeOwnerRead", 0))),
}
BINDINGS["M05_ABSENT_RECEIPT"] = {
    "decision": lambda r: "not_found" if r.get("ok") is False else "found",
    "receiptPresent": lambda r: _b((r.get("receiptsAfter", 0)) > 0),
    "starts": lambda r: _s(r.get("launchesAfter")),
}
BINDINGS["M05_MISSING_OWNER_PROVENANCE"] = {
    "owner": lambda r: "absent" if r.get("propagatedOwnerSessionId") is None else "present",
    "retainedJobPresent": lambda r: _b(r.get("retainedJobPresent")),
    "receiptCreated": lambda r: _b((r.get("receiptCountAfterRead", 0)) > 0),
    "decision": lambda r: "retained" if r.get("readOk") is True else "not_retained",
    "consumed": lambda r: _b(r.get("receiptCountAfterRead") != r.get("receiptCount")),
}
BINDINGS["M06_REPEAT_STATUS"] = {
    "decision": lambda r: "retained" if r.get("state") == "cancelled" else "other",
    "repeatedEqual": lambda r: _b(
        r.get("statesDistinct") == 1 and r.get("stdoutsDistinct") == 1 and r.get("stderrsDistinct") == 1 and r.get("exitCodesDistinct") == 1
    ),
    "consumed": lambda r: _b((r.get("launchDeltaFromReads", 0)) != 0),
    "starts": lambda r: _s(r.get("launchDeltaFromReads")),
    "launchDelta": lambda r: _s(r.get("launchDeltaFromReads")),
}
BINDINGS["A01_ASK_PENDING"] = {
    "dispatchAllowed": lambda r: "true" if r.get("policyDecisionKind") == "allow" else "false",
    "attempts": lambda r: _s(r.get("prepareAttemptDelta")),
    "starts": lambda r: _s(r.get("fixtureStartDelta")),
}
BINDINGS["A02_DENIED"] = {
    "dispatchAllowed": lambda r: "false" if (r.get("approved") is False or r.get("policyDecisionKind") == "deny") else "true",
    "attempts": lambda r: _s(r.get("prepareAttemptDelta")),
    "starts": lambda r: _s(r.get("fixtureStartDelta")),
}
BINDINGS["A03_FOREIGN_STALE_MISMATCH"] = {
    "handledNoopIsNotApproval": lambda r: _b(r.get("wrongIdentityHandled") is True and r.get("pendingUntouchedAfterWrongIdentity") is True),
    "wrongIdentityAttempts": lambda r: _s(r.get("prepareAttemptDeltaAfterWrongIdentity")),
    "wrongIdentityStarts": lambda r: _s(r.get("fixtureStartDeltaAfterWrongIdentity")),
    "duplicateAttempts": lambda r: _s(0 if r.get("duplicateHandled") is False else 1),
    "duplicateStarts": lambda r: _s(0 if r.get("duplicateHandled") is False else 1),
    "duplicateReapprove": lambda r: _b(r.get("duplicateHandled")),
}
BINDINGS["A04_APPROVED_RECEIVING_SEAM"] = {
    "dispatchAllowed": lambda r: _b(r.get("approvalApproved") is True),
    "attempts": lambda r: _s(r.get("prepareAttemptDelta")),
    "starts": lambda r: _s(r.get("fixtureStartDelta")),
}
BINDINGS["A04_BLOCKED_PREREQUISITE"] = {
    "attempts": lambda r: _s(r.get("prepareAttemptDelta")),
    "starts": lambda r: _s(r.get("fixtureStartDelta")),
}
BINDINGS["A06_CONSERVATION"] = {
    "siblingDispatchAllowed": lambda r: _b(r.get("siblingApproved") is True),
    "siblingAttempts": lambda r: _s(r.get("prepareAttemptDeltaAcrossControls")),
    "siblingStarts": lambda r: _s(r.get("fixtureStartDeltaAcrossControls")),
    "readGrantsWrite": lambda r: "true" if r.get("redirectWritePolicyDecisionKind") == "allow" else "false",
    "readGrantsRevert": lambda r: "true" if r.get("redirectWritePolicyDecisionKind") == "allow" else "false",
    "readOnly": lambda r: "true" if r.get("readPolicyDecisionKind") in ("ask", "allow") else "false",
}

# Independently recomputed invariants over the OBSERVED rows (production contract)
INVARIANTS = {
    "M01_OWNER_PROPAGATION": [("receiptCountAfterTerminal == 1", lambda r: r.get("receiptCountAfterTerminal") == 1)],
    "M02_RETAINED_CONTENT": [
        ("aEvictedAfterB", lambda r: r.get("aEvictedAfterB") is True),
        ("aEvictedCode unknown_job", lambda r: r.get("aEvictedCode") == "unknown_job"),
        ("retainedAfterCapCount + evictedCount == launches", lambda r: (r.get("retainedAfterCapCount", 0) + r.get("evictedCount", 0)) == r.get("launches")),
        ("aPreEvictionStdout nonempty", lambda r: isinstance(r.get("aPreEvictionStdout"), str) and len(r.get("aPreEvictionStdout")) > 0),
    ],
    "M03_FOREIGN_FIRST": [
        ("receipts conserved", lambda r: r.get("receiptsAfterForeign") == r.get("receiptsBeforeForeign")),
        ("unconsumed conserved", lambda r: r.get("unconsumedAfterForeign") == r.get("unconsumedBeforeForeign")),
        ("launches conserved", lambda r: r.get("launchesAfterForeign") == r.get("launchesBeforeForeign")),
    ],
    "M04_RIGHTFUL_RECEIPT": [
        ("exactly one receipt consumed", lambda r: r.get("receiptsAfterOwnerRead") == (r.get("receiptsBeforeOwnerRead", -9) - 1)),
        ("job leaves unconsumed", lambda r: r.get("jobId") not in (r.get("unconsumedAfterOwnerRead") or [])),
        ("launches conserved", lambda r: r.get("launchesAfterOwnerRead") == r.get("launchesBeforeOwnerRead")),
    ],
    "M05_ABSENT_RECEIPT": [
        ("no receipt created", lambda r: r.get("receiptsAfter") == r.get("receiptsBefore")),
        ("no launch", lambda r: r.get("launchesAfter") == 0),
    ],
    "M05_MISSING_OWNER_PROVENANCE": [
        ("no receipt manufactured", lambda r: r.get("receiptCountAfterRead") == 0),
        ("capacity drop zero", lambda r: r.get("capacityDroppedReceiptCount") == 0),
        ("retained orphan present", lambda r: r.get("retainedJobPresent") is True),
    ],
    "M06_REPEAT_STATUS": [
        ("observation-delta starts zero", lambda r: r.get("launchDeltaFromReads") == 0),
        ("launches unchanged across reads", lambda r: r.get("launchesAfterReads") == r.get("launchesBeforeReads")),
        ("three reads", lambda r: r.get("reads") == 3),
    ],
    "M03_M04_SAME_RECEIPT_CONTINUATION": [
        ("foreign conserved the receipt", lambda r: r.get("receiptsAfterForeign") == r.get("receiptsStart")),
        ("owner consumed exactly one", lambda r: r.get("receiptsAfterOwnerRead") == (r.get("receiptsAfterForeign", -9) - 1)),
        ("launches unchanged", lambda r: r.get("launchesAfterOwnerRead") == r.get("launchesStart")),
        ("foreign refused", lambda r: r.get("foreignToolOk") is False),
        ("owner observation", lambda r: r.get("ownerObservation") == "evicted_receipt"),
    ],
    "A01_ASK_PENDING": [
        ("no attempt and no start while unresolved", lambda r: r.get("prepareAttemptDelta") == 0 and r.get("fixtureStartDelta") == 0),
        ("no destination effect", lambda r: r.get("destinationExistsAfter") is False),
    ],
    "A02_DENIED": [
        ("approved false", lambda r: r.get("approved") is False),
        ("no attempt and no start", lambda r: r.get("prepareAttemptDelta") == 0 and r.get("fixtureStartDelta") == 0),
    ],
    "A03_FOREIGN_STALE_MISMATCH": [
        ("pending slot conserved", lambda r: r.get("pendingUntouchedAfterWrongIdentity") is True),
        ("matched response approved once", lambda r: r.get("matchedApproved") is True),
        ("no receiving attempt at matched phase", lambda r: r.get("prepareAttemptDeltaAfterMatched") == 0 and r.get("fixtureStartDeltaAfterMatched") == 0),
    ],
    "A04_APPROVED_RECEIVING_SEAM": [
        ("approval coordinator is not a dispatch", lambda r: r.get("prepareAttemptDeltaBeforeApproval") == 0 and r.get("fixtureStartDeltaBeforeApproval") == 0),
        ("exactly one attempt and one fixture start", lambda r: r.get("prepareAttemptDelta") == 1 and r.get("fixtureStartDelta") == 1),
        ("no destination effect", lambda r: r.get("destinationExistsAfter") is False),
        ("fixture row never claims a native start", lambda r: r.get("nativeStarts") == "NOT_EXECUTED"),
    ],
    "A04_BLOCKED_PREREQUISITE": [
        ("attempt without start", lambda r: r.get("prepareAttemptDelta") == 1 and r.get("fixtureStartDelta") == 0),
        ("prepare failure counted", lambda r: r.get("prepareFailures") == 1),
        ("fixture row never claims a native start", lambda r: r.get("nativeStarts") == "NOT_EXECUTED"),
    ],
    "A06_CONSERVATION": [
        ("sibling pending distinct", lambda r: r.get("siblingPendingDistinctFromFirst") is True),
        ("sibling not approved", lambda r: r.get("siblingApproved") is False),
        ("no destination effect", lambda r: r.get("destinationFirstExists") is False and r.get("destinationSiblingExists") is False and r.get("destinationOutsideExists") is False),
    ],
}


def parse_oracle(text):
    rows, dup = {}, []
    for line in text.splitlines():
        if not line.startswith("AA0532C4C3_MODEL|"):
            continue
        key, fields = None, {}
        for part in line.split("|")[1:]:
            k, _, v = part.partition("=")
            if k == "key":
                key = v
            else:
                fields[k] = v
        if key is None:
            continue
        if key in rows:
            dup.append(key)
        rows[key] = fields
    return rows, dup


def load_rows(text):
    """Strict JSONL parse with structural rejection."""
    problems, rows = [], []
    for i, line in enumerate(text.splitlines()):
        if not line.strip():
            continue
        try:
            rec = json.loads(line)
        except Exception:
            problems.append(f"malformed_row:{i}")
            continue
        if not isinstance(rec, dict) or not isinstance(rec.get("key"), str) or not rec.get("key"):
            problems.append(f"missing_key:{i}")
            continue
        if not isinstance(rec.get("invocationId"), str):
            problems.append("missing_invocation_id")
        rows.append(rec)
    keys = [r["key"] for r in rows]
    dups = sorted({k for k in keys if keys.count(k) > 1})
    if dups:
        problems.append("duplicate_key:" + ",".join(dups))
    invs = sorted({r.get("invocationId") for r in rows if isinstance(r.get("invocationId"), str)})
    if len(invs) > 1:
        problems.append("mixed_invocation_id")
    return rows, sorted(set(problems))


def compare(scope, w1_rows, w2_rows, oracle):
    obs, collisions = {}, []
    for r in list(w1_rows) + list(w2_rows):
        if r["key"] in obs:
            collisions.append(r["key"])
        obs[r["key"]] = r
    required = {"full": DIRECT_MANAGER + DIRECT_APPROVAL, "manager": DIRECT_MANAGER, "approval": DIRECT_APPROVAL}[scope]

    matched, mismatches, missing = [], [], []
    for key in required:
        if key not in obs:
            missing.append(key)
            continue
        if key not in oracle:
            missing.append(key + ":no_oracle_row")
            continue
        spec = BINDINGS.get(key)
        if spec is None:
            missing.append(key + ":no_binding")
            continue
        row, orow = obs[key], oracle[key]
        for ofield, bind in spec.items():
            if ofield not in orow:
                missing.append(f"{key}.{ofield}:oracle_field_absent")
                continue
            try:
                bound = bind(row)
            except Exception as exc:
                mismatches.append({"key": key, "field": ofield, "bound": f"bind_error:{exc}", "oracle": orow[ofield]})
                continue
            if bound == orow[ofield]:
                matched.append(f"{key}.{ofield}")
            else:
                mismatches.append({"key": key, "field": ofield, "bound": bound, "oracle": orow[ofield]})

    invariant_failures = []
    for key, checks in INVARIANTS.items():
        if key not in obs:
            continue
        for name, fn in checks:
            try:
                ok = bool(fn(obs[key]))
            except Exception as exc:
                ok, name = False, f"{name} (error {exc})"
            if not ok:
                invariant_failures.append({"key": key, "invariant": name})

    model_only = sorted(k for k in MODEL_ONLY if k in oracle)
    model_only_ok = all(oracle[k].get("classification") == "MODEL_ONLY" for k in model_only)
    model_only_in_direct = sorted(k for k in MODEL_ONLY if k in obs)
    historical_present = sorted(set(obs) & HISTORICAL_EXCLUDED)
    excluded = model_only + historical_present
    context_present = sorted(set(obs) & set(CONTEXT_KEYS))
    unattributed = sorted(
        set(obs) - set(DIRECT_MANAGER) - set(DIRECT_APPROVAL) - set(CONTEXT_KEYS) - HISTORICAL_EXCLUDED - set(MODEL_ONLY)
    )
    return {
        "scope": scope,
        "requiredKeys": required,
        "requiredCount": len(required),
        "directKeysPresent": sorted(k for k in required if k in obs),
        "directMatchedFieldCount": len(matched),
        "matched": matched,
        "mismatches": mismatches,
        "missing": missing,
        "invariantFailures": invariant_failures,
        "excludedKeys": excluded,
        "excludedReasons": {k: ("MODEL_ONLY" if k in MODEL_ONLY else "HISTORICAL_DIRECT_ONLY_DISCRIMINATOR") for k in excluded},
        "modelOnlyClassifiedOk": model_only_ok,
        "modelOnlyPromotedToDirect": model_only_in_direct,
        "contextKeysPresent": context_present,
        "unattributedKeys": unattributed,
        "duplicateObservedKeys": sorted(set(collisions)),
    }


def verdict(rec, structural_w1, structural_w2, oracle_dups):
    fails = []
    if structural_w1:
        fails.append("w1_structure:" + ";".join(structural_w1))
    if structural_w2:
        fails.append("w2_structure:" + ";".join(structural_w2))
    if oracle_dups:
        fails.append("oracle_duplicate_keys:" + ",".join(sorted(set(oracle_dups))))
    if rec["missing"]:
        fails.append("missing:" + ",".join(rec["missing"]))
    if rec["mismatches"]:
        fails.append("mismatch:" + ",".join(f"{m['key']}.{m['field']}" for m in rec["mismatches"]))
    if rec["invariantFailures"]:
        fails.append("invariant:" + ",".join(f"{i['key']}.{i['invariant']}" for i in rec["invariantFailures"]))
    if not rec["modelOnlyClassifiedOk"]:
        fails.append("model_only_misclassified")
    if rec["modelOnlyPromotedToDirect"]:
        fails.append("model_only_promoted_to_direct:" + ",".join(rec["modelOnlyPromotedToDirect"]))
    if rec["unattributedKeys"]:
        fails.append("unattributed:" + ",".join(rec["unattributedKeys"]))
    if rec["duplicateObservedKeys"]:
        fails.append("duplicate_observed:" + ",".join(rec["duplicateObservedKeys"]))
    return (len(fails) == 0), fails


def evaluate(scope, w1_text, w2_text, oracle_text):
    w1_rows, p1 = load_rows(w1_text)
    w2_rows, p2 = load_rows(w2_text)
    oracle, odup = parse_oracle(oracle_text)
    rec = compare(scope, w1_rows, w2_rows, oracle)
    ok, fails = verdict(rec, p1, p2, odup)
    return ok, fails, rec


def _mutate_rows(text, key, **changes):
    out = [json.loads(l) for l in text.splitlines() if l.strip()]
    for r in out:
        if r.get("key") == key:
            r.update(changes)
    return "\n".join(json.dumps(r, sort_keys=True) for r in out) + "\n"


def _dump(rows):
    return "\n".join(json.dumps(r, sort_keys=True) for r in rows) + "\n"


def controls(scope, w1_text, w2_text, oracle_text):
    """baseline -> individual perturbation -> exact intended rejection -> baseline restored."""
    base_ok, base_fails, _ = evaluate(scope, w1_text, w2_text, oracle_text)
    w1_rows = [json.loads(l) for l in w1_text.splitlines() if l.strip()]
    w2_rows = [json.loads(l) for l in w2_text.splitlines() if l.strip()]
    rows = [{"control": "BASELINE", "verdict": "PASS" if base_ok else "FAIL", "failures": base_fails}]

    APPROVAL_ONLY = {"A01_PENDING_EXTRA_DISPATCH", "A02_DENIED_EXTRA_DISPATCH", "A03_HANDLED_NOOP_AS_APPROVAL",
                     "A03_DUPLICATE_REAPPROVE", "A04_ATTEMPT_AS_START", "A04_EXTRA_START_WITHOUT_PREREQUISITE",
                     "A06_SIBLING_AUTHORITY_WIDENED", "FIXTURE_CLAIMING_NATIVE_ARTIFACT", "MODEL_ONLY_BYTES_AS_MEASURED"}
    MANAGER_ONLY = {"M05_RETAINED_AS_ABSENT", "M05_OWNER_BACKFILLED", "M03_FOREIGN_CONSUMED",
                    "M06_DISTINCT_COUNT_MISMATCH", "M06_STATUS_READ_EXTRA_START", "M03_M04_WRONG_RECEIPT_JOIN",
                    "Q1_MISBOUND_ORACLE_NOT_FOUND", "MISSING_KEY", "BOOL_INT_CONFLATION", "INVALID_ENUM_ORACLE",
                    "HISTORICAL_ROW_SUBSTITUTED"}
    def run(name, w1t, w2t, ot):
        if scope == "manager" and name in APPROVAL_ONLY:
            rows.append({"control": name, "verdict": "OUT_OF_SCOPE_FOR_MANAGER_SCOPE", "failures": [],
                         "mismatches": [], "missing": []})
            return
        if scope == "approval" and name in MANAGER_ONLY:
            rows.append({"control": name, "verdict": "OUT_OF_SCOPE_FOR_APPROVAL_SCOPE", "failures": [],
                         "mismatches": [], "missing": []})
            return
        ok, fails, rec = evaluate(scope, w1t, w2t, ot)
        rows.append({"control": name, "verdict": "REJECTED" if not ok else "ACCEPTED_UNEXPECTEDLY",
                     "failures": fails, "mismatches": [f"{m['key']}.{m['field']}" for m in rec["mismatches"]],
                     "missing": rec["missing"]})

    def skipped(name):
        rows.append({"control": name, "verdict": "OUT_OF_SCOPE_FOR_SELECTED_SCOPE", "failures": [],
                     "mismatches": [], "missing": []})

    inv = w1_rows[0]["invocationId"] if w1_rows else "inv"
    inv2 = w2_rows[0]["invocationId"] if w2_rows else "inv2"
    run("Q1_MISBOUND_ORACLE_NOT_FOUND", w1_text, w2_text,
        oracle_text.replace("decision=retained", "decision=not_found"))
    run("Q2_DUPLICATED_MANAGER_ROWS", _dump(w1_rows + w1_rows), w2_text, oracle_text)
    run("MISSING_KEY", _dump([r for r in w1_rows if r["key"] != "M02_RETAINED_CONTENT"]), w2_text, oracle_text)
    run("EXTRA_UNATTRIBUTED_KEY", _dump(w1_rows + [{"key": "ZZ_EXTRA_KEY", "invocationId": inv}]), w2_text, oracle_text)
    mixed = [dict(r) for r in w1_rows]
    mixed[0] = dict(mixed[0], invocationId="w1-other-invocation")
    run("MIXED_INVOCATION_PROVENANCE", _dump(mixed), w2_text, oracle_text)
    run("MALFORMED_ROW", w1_text + '{"key":"BROKEN"\n', w2_text, oracle_text)
    run("BOOL_INT_CONFLATION", _mutate_rows(w1_text, "M05_MISSING_OWNER_PROVENANCE", readOk=1), w2_text, oracle_text)
    run("INVALID_ENUM_ORACLE", w1_text, w2_text, oracle_text.replace("decision=refused_foreign", "decision=refused_sometimes"))
    run("MODEL_ONLY_PROMOTED_TO_DIRECT", w1_text,
        _dump(w2_rows + [{"key": "A05_NATIVE_COMPOSED_ARTIFACT", "invocationId": inv2, "claimed": "DIRECT"}]), oracle_text)
    run("HISTORICAL_ROW_SUBSTITUTED",
        _dump([r for r in w1_rows if r["key"] != "M03_FOREIGN_FIRST"] + [{"key": "DQ3_RECEIPT_CONSUMED_BEFORE_FOREIGN", "invocationId": inv}]), w2_text, oracle_text)
    run("M05_RETAINED_AS_ABSENT", _mutate_rows(w1_text, "M05_MISSING_OWNER_PROVENANCE", readOk=False), w2_text, oracle_text)
    run("M05_OWNER_BACKFILLED", _mutate_rows(w1_text, "M05_MISSING_OWNER_PROVENANCE", propagatedOwnerSessionId="session-aa0532c4c3"), w2_text, oracle_text)
    run("M03_FOREIGN_CONSUMED", _mutate_rows(w1_text, "M03_FOREIGN_FIRST", receiptsAfterForeign=1), w2_text, oracle_text)
    run("M06_DISTINCT_COUNT_MISMATCH", _mutate_rows(w1_text, "M06_REPEAT_STATUS", stdoutsDistinct=2), w2_text, oracle_text)
    run("M06_STATUS_READ_EXTRA_START", _mutate_rows(w1_text, "M06_REPEAT_STATUS", launchDeltaFromReads=1), w2_text, oracle_text)
    run("M03_M04_WRONG_RECEIPT_JOIN", _mutate_rows(w1_text, "M03_M04_SAME_RECEIPT_CONTINUATION", receiptsAfterOwnerRead=2), w2_text, oracle_text)
    run("A01_PENDING_EXTRA_DISPATCH", w1_text, _mutate_rows(w2_text, "A01_ASK_PENDING", prepareAttemptDelta=1), oracle_text)
    run("A02_DENIED_EXTRA_DISPATCH", w1_text, _mutate_rows(w2_text, "A02_DENIED", fixtureStartDelta=1), oracle_text)
    run("A03_HANDLED_NOOP_AS_APPROVAL", w1_text, _mutate_rows(w2_text, "A03_FOREIGN_STALE_MISMATCH", wrongIdentityHandled=False), oracle_text)
    run("A03_DUPLICATE_REAPPROVE", w1_text, _mutate_rows(w2_text, "A03_FOREIGN_STALE_MISMATCH", duplicateHandled=True), oracle_text)
    run("A04_ATTEMPT_AS_START", w1_text, _mutate_rows(w2_text, "A04_BLOCKED_PREREQUISITE", fixtureStartDelta=1), oracle_text)
    run("A04_EXTRA_START_WITHOUT_PREREQUISITE", w1_text, _mutate_rows(w2_text, "A04_APPROVED_RECEIVING_SEAM", fixtureStartDelta=2), oracle_text)
    run("A06_SIBLING_AUTHORITY_WIDENED", w1_text, _mutate_rows(w2_text, "A06_CONSERVATION", siblingApproved=True), oracle_text)
    run("FIXTURE_CLAIMING_NATIVE_ARTIFACT", w1_text, _mutate_rows(w2_text, "A04_APPROVED_RECEIVING_SEAM", nativeStarts="EXECUTED"), oracle_text)
    run("MODEL_ONLY_BYTES_AS_MEASURED", w1_text, w2_text,
        oracle_text.replace("|key=A05_NATIVE_COMPOSED_ARTIFACT|classification=MODEL_ONLY",
                            "|key=A05_NATIVE_COMPOSED_ARTIFACT|classification=MEASURED"))

    restored_ok, restored_fails, _ = evaluate(scope, w1_text, w2_text, oracle_text)
    rows.append({"control": "BASELINE_RESTORED", "verdict": "PASS" if restored_ok else "FAIL",
                 "failures": restored_fails, "identical_to_initial_baseline": (restored_ok == base_ok and restored_fails == base_fails)})
    return rows


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--w1", required=True)
    ap.add_argument("--w2", required=True)
    ap.add_argument("--oracle", required=True)
    ap.add_argument("--scope", default="full", choices=["full", "manager", "approval"])
    ap.add_argument("--out", default=None)
    ap.add_argument("--controls", action="store_true")
    args = ap.parse_args(argv)
    w1_text = Path(args.w1).read_text(encoding="utf-8")
    w2_text = Path(args.w2).read_text(encoding="utf-8")
    oracle_text = Path(args.oracle).read_text(encoding="utf-8")
    ok, fails, rec = evaluate(args.scope, w1_text, w2_text, oracle_text)
    receipt = {
        "scope": args.scope,
        "verdict": "PASS" if ok else "FAIL",
        "failures": fails,
        "counts": {
            "expected": rec["requiredCount"],
            "directPresent": len(rec["directKeysPresent"]),
            "matchedFields": rec["directMatchedFieldCount"],
            "missing": len(rec["missing"]),
            "mismatch": len(rec["mismatches"]),
            "invariantFailures": len(rec["invariantFailures"]),
            "excluded": len(rec["excludedKeys"]),
            "contextKeys": len(rec["contextKeysPresent"]),
        },
        "inputs": {"w1": args.w1, "w2": args.w2, "oracle": args.oracle},
        "comparison": rec,
    }
    if args.controls:
        receipt["controls"] = controls(args.scope, w1_text, w2_text, oracle_text)
        ctrl = [c for c in receipt["controls"] if c["control"] not in ("BASELINE", "BASELINE_RESTORED") and not str(c["verdict"]).startswith("OUT_OF_SCOPE")]
        receipt["controlsSummary"] = {
            "total": len(ctrl),
            "rejected": sum(1 for c in ctrl if c["verdict"] == "REJECTED"),
            "acceptedUnexpectedly": sum(1 for c in ctrl if c["verdict"] == "ACCEPTED_UNEXPECTEDLY"),
        }
    text = json.dumps(receipt, indent=2, sort_keys=True) + "\n"
    if args.out:
        Path(args.out).write_text(text, encoding="utf-8")
    print(json.dumps({"scope": args.scope, "verdict": receipt["verdict"], "failures": fails,
                      "counts": receipt["counts"], "controls": receipt.get("controlsSummary")}, sort_keys=True))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())






