#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C14 — fail-closed seal pairing validation.

Validates the EXACT receipt <-> context <-> raw <-> verdict pairing of an
admitted run. A GREEN verdict string that is not bound to the exact raw pair of
this invocation is refused and no success marker/manifest is written.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
import sys

sys.dont_write_bytecode = True
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import c14_admission as A  # noqa: E402


def _load(p):
    with open(p, encoding="utf-8") as fh:
        return json.load(fh)


def seal_check(run_dir):
    """Return (ok, reasons, pairing). Fail-closed."""
    reasons = []
    pairing = {}
    rp = os.path.join(run_dir, "receipt.json")
    cp = os.path.join(run_dir, "invocation-context.json")
    vp = os.path.join(run_dir, "verdict.log")
    report = os.path.join(run_dir, "run-report.json")
    for p in (rp, cp, vp, report):
        if not os.path.isfile(p):
            reasons.append("required evidence file ABSENT: %s" % os.path.basename(p))
    if reasons:
        return False, reasons, pairing
    receipt, context, rep = _load(rp), _load(cp), _load(report)
    try:
        verdict = _load(vp)
    except Exception as exc:  # noqa: BLE001
        return False, ["verdict.log is not valid JSON: %s" % exc], {}
    if receipt.get("invocationContextSha256") != A.sha256_file(cp):
        reasons.append("receipt does not bind THIS invocation context")
    if receipt.get("invocationId") != context.get("invocationId"):
        reasons.append("receipt.invocationId != context.invocationId")
    if receipt.get("artefacts") != context.get("artefacts"):
        reasons.append("receipt artefacts != context artefacts")
    if receipt.get("stepExits") != {s["name"]: s["exit"] for s in context.get("steps", [])}:
        reasons.append("receipt stepExits do not match the captured steps")
    disp = receipt.get("comparatorDispatches")
    if disp != 1:
        reasons.append("comparatorDispatches is %r, expected exactly 1" % disp)
    # verdict must be bound to the EXACT raw pair and its own comparator stdout
    rec = rep.get("verdict") or {}
    if rec.get("stdoutSha256") != A.sha256_file(vp):
        reasons.append("recorded verdict stdout digest does not bind verdict.log")
    if rec.get("exit") != 0 or verdict.get("status") != "GREEN":
        reasons.append("verdict is not a GREEN comparator exit-0 result")
    arts = receipt.get("artefacts", {})
    argv = receipt.get("comparatorArgv") or []
    pair = argv[-2:] if len(argv) >= 2 else []
    for i, label in enumerate(("expected", "observed")):
        art = arts.get(label, {})
        if not A.is_sha256(art.get("sha256", "")):
            reasons.append("artefact %s has no recorded digest" % label)
            continue
        # the raw file named in comparatorArgv must be this artefact, and the
        # COMMITTED EVIDENCE copy (same basename, inside run_dir) must be the
        # byte-identical artefact the comparator consumed.
        raw_path = pair[i] if i < len(pair) else ""
        if not raw_path:
            reasons.append("%s raw file named by comparatorArgv is ABSENT" % label)
            continue
        base = os.path.basename(raw_path)
        ev_path = os.path.join(run_dir, base)
        if not os.path.isfile(ev_path):
            reasons.append("%s evidence raw %s is ABSENT" % (label, base))
            continue
        if A.sha256_file(ev_path) != art["sha256"]:
            reasons.append("%s evidence raw bytes != recorded invocation artefact" % label)
        if os.path.getsize(ev_path) != art.get("sizeBytes"):
            reasons.append("%s evidence raw size != recorded invocation size" % label)
        if os.path.isfile(raw_path) and A.sha256_file(raw_path) != art["sha256"]:
            reasons.append("%s comparator-consumed raw bytes != recorded artefact" % label)
    if verdict.get("requiredRows") != verdict.get("executedRows"):
        reasons.append("verdict requiredRows != executedRows")
    compared = verdict.get("requiredFields")
    if compared is None:
        compared = verdict.get("comparedFields")
    if compared != verdict.get("passedFields"):
        reasons.append("verdict required/compared fields != passedFields")
    pairing["verdictStdoutSha256"] = A.sha256_file(vp)
    pairing["raw"] = {k: arts.get(k, {}).get("sha256") for k in ("expected", "observed")}
    return (len(reasons) == 0), reasons, pairing


def write_manifest(run_dir, files):
    """Write a manifest ONLY for a validated pairing; never on refusal."""
    ok, reasons, pairing = seal_check(run_dir)
    if not ok:
        return False, reasons, None
    rows = []
    for f in sorted(files):
        p = os.path.join(run_dir, f)
        if not os.path.isfile(p):
            return False, ["manifest member ABSENT: %s" % f], None
        rows.append("%s  %s" % (A.sha256_file(p), f))
    with open(os.path.join(run_dir, "SEAL_MANIFEST.txt"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(rows) + "\n")
    return True, [], pairing
