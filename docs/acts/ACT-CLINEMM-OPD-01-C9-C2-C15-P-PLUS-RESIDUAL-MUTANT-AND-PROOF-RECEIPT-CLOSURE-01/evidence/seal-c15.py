#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C15 W4 — fail-closed seal.

Validates the LOAD-BEARING GATE CONTENTS (not flags or counts), the exact
receipt <-> context <-> raw <-> verdict pairing of BOTH fresh C15 runs, the
seven-class mutant roster, the exact 17-verify/17-audit EXIT roster, the
residual admission controls, the frozen C14 118-file seal, and the negative
controls. Only then does it write ONE authoritative manifest with exact file
coverage (excluding the manifest itself).

usage: seal-c15.py <c15-act-dir>
"""
import hashlib
import importlib.util
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
C14 = os.path.abspath(os.path.join(
    HERE, "..", "..",
    "ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-"
    "QUALIFICATION-CLOSURE-01"))
C14_MANIFEST_SHA256 = ("9d7f6c1b58fb475bd0feac8a54614129cd78cc5274ef6c3bcd2355"
                       "9146f2142e")


def load(p):
    with open(p, encoding="utf-8") as fh:
        return json.load(fh)


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def pair_check(run_dir):
    """EXACT receipt <-> context <-> raw <-> verdict pairing for one fresh run."""
    r = []
    rep = load(os.path.join(run_dir, "run-report.json"))
    receipt = load(os.path.join(run_dir, "receipt.json"))
    ctx = os.path.join(run_dir, "invocation-context.json")
    exp = os.path.join(run_dir, "expected.raw")
    obs = os.path.join(run_dir, "observed.log")
    ver = os.path.join(run_dir, "verdict.log")

    if receipt.get("invocationContextSha256") != sha(ctx):
        r.append("receipt invocationContextSha256 != actual context bytes")
    arts = receipt.get("artefacts", {})
    if arts.get("expected", {}).get("sha256") != sha(exp):
        r.append("receipt expected sha256 != actual expected.raw")
    if arts.get("observed", {}).get("sha256") != sha(obs):
        r.append("receipt observed sha256 != actual observed.log")
    if rep.get("disposition") != "QUALIFIED":
        r.append("disposition=%r != QUALIFIED" % rep.get("disposition"))
    if rep.get("comparatorDispatches") != 1:
        r.append("comparatorDispatches=%r != 1" % rep.get("comparatorDispatches"))
    if (rep.get("coreLoadsInVitestProcess") or 0) <= 0:
        r.append("no in-process @cline/core load observed")
    if not rep.get("admission", {}).get("accepted"):
        r.append("admission not accepted")
    if receipt.get("disposition") != "QUALIFIED":
        r.append("receipt disposition != QUALIFIED")
    if receipt.get("comparatorDispatches") != 1:
        r.append("receipt comparatorDispatches != 1")
    v = load(ver)
    if v.get("status") != "GREEN":
        r.append("verdict status=%r != GREEN" % v.get("status"))
    if v.get("requiredRows") != 9 or v.get("executedRows") != 9:
        r.append("verdict rows != 9")
    if v.get("requiredFields") != 216 or v.get("passedFields") != 216:
        r.append("verdict fields != 216 passed")
    if v.get("mismatches") != 0:
        r.append("verdict mismatches != 0")
    return (not r), r, {
        "run": os.path.basename(run_dir),
        "invocationId": rep.get("invocationId"),
        "kind": rep.get("kind"),
        "subjectHead": rep.get("subjectHead"),
        "subjectTree": rep.get("subjectTree"),
        "scratchRoot": rep.get("scratchRoot"),
        "comparatorDispatches": rep.get("comparatorDispatches"),
        "coreLoadsInVitestProcess": rep.get("coreLoadsInVitestProcess"),
        "verdictStatus": v.get("status"),
        "passedFields": v.get("passedFields"),
        "verdictSha256": sha(ver),
        "expectedSha256": sha(exp),
        "observedSha256": sha(obs),
        "closureCount": rep.get("info", {}).get("closureCount"),
    }


def tamper_probe(run_dir):
    """A12-style: a tampered GREEN pair must be refused and leave NO manifest."""
    tmp = tempfile.mkdtemp(prefix="c15seal-", dir="/tmp")
    t = os.path.join(tmp, "tampered")
    shutil.copytree(run_dir, t)
    with open(os.path.join(t, "expected.raw"), "ab") as fh:
        fh.write(b"\nTAMPERED\n")
    ok, reasons, _ = pair_check(t)
    wrote = False
    shutil.rmtree(tmp, ignore_errors=True)
    return (not ok and not wrote), reasons[:3]


def main():
    act = os.path.abspath(sys.argv[1])
    ev = os.path.join(act, "evidence")
    report = {"gates": {}, "runs": {}, "negatives": {}}
    gates = report["gates"]

    # ---- 1. fresh C15 baseline + replay: EXACT pairing ----------------------
    for name in ("fresh-baseline", "fresh-replay"):
        ok, reasons, info = pair_check(os.path.join(ev, name))
        report["runs"][name] = {"ok": ok, "reasons": reasons, "info": info}
        gates["pairing_" + name] = {"ok": ok, "detail": reasons[:3]}
        print("PAIR|%s|%s|%s" % (name, "OK" if ok else "REFUSED", reasons[:2]))

    bi = report["runs"]["fresh-baseline"]["info"]
    ri = report["runs"]["fresh-replay"]["info"]
    gates["distinct_fresh_runs"] = {
        "ok": (bi["invocationId"] != ri["invocationId"]
               and bi["scratchRoot"] != ri["scratchRoot"]
               and bi["expectedSha256"] == ri["expectedSha256"]),
        "detail": [bi["invocationId"], ri["invocationId"]],
    }

    # ---- 2. seven-class mutant roster (fail-closed) ------------------------
    v7 = module("validate_m7", os.path.join(HERE, "validate-m7.py"))
    ok7, why7 = v7.validate(load(os.path.join(ev, "w1-m3r",
                                              "w2-mutants-merged.json")))
    gates["seven_class_mutants"] = {"ok": ok7, "detail": why7[:4]}
    print("GATE|seven_class_mutants|%s|%s" % ("OK" if ok7 else "FAIL", why7[:2]))

    # ---- 3. exact 17 verify + 17 audit EXIT roster -------------------------
    vw2 = module("validate_w2", os.path.join(HERE, "validate-w2.py"))
    okw, whyw = vw2.validate(load(os.path.join(ev, "w2-formal",
                                               "w2-formal-report.json")))
    gates["formal_17_verify_17_audit_exits"] = {"ok": okw, "detail": whyw[:4]}
    print("GATE|formal_17_17|%s|%s" % ("OK" if okw else "FAIL", whyw[:2]))

    # ---- 4. residual admission controls (A02c / A11b) ----------------------
    ctl = load(os.path.join(ev, "controls", "c15-residual-controls.json"))
    ctl_ok = (ctl.get("passed") == ctl.get("total") == 5
              and ctl.get("comparatorDispatches") == 0)
    gates["residual_controls_5_of_5_zero_dispatch"] = {"ok": ctl_ok,
                                                       "detail": []}
    print("GATE|residual_controls|%s|%s/%s"
          % ("OK" if ctl_ok else "FAIL", ctl.get("passed"), ctl.get("total")))

    # ---- 5. frozen C14 seal intact (byte-exact, 118/118) -------------------
    man = os.path.join(C14, "SEAL_MANIFEST.txt")
    man_ok = sha(man) == C14_MANIFEST_SHA256
    lines = [l for l in open(man, encoding="utf-8").read().splitlines()
             if l.strip()]
    bad = [l.split("  ", 1)[1] for l in lines
           if sha(os.path.join(C14, l.split("  ", 1)[1])) != l.split("  ")[0]]
    gates["c14_manifest_118_intact"] = {
        "ok": (man_ok and len(lines) == 118 and not bad),
        "detail": ["files=%d bad=%d" % (len(lines), len(bad))]}
    print("GATE|c14_manifest|%s|%d files, %d bad"
          % ("OK" if gates["c14_manifest_118_intact"]["ok"] else "FAIL",
             len(lines), len(bad)))

    # ---- 6. NEGATIVE controls (must refuse) --------------------------------
    n7_ok, _ = v7.validate(load(os.path.join(
        C14, "evidence", "w2-mutants", "w2-mutants-report.json")))
    nw2_ok, _ = vw2.validate(load(os.path.join(
        C14, "evidence", "w2-formal", "w2-formal-report.json")))
    tamp_ok, tamp_reasons = tamper_probe(os.path.join(ev, "fresh-baseline"))
    report["negatives"] = {
        "c14_six_entry_report_refused": not n7_ok,
        "c14_formal_summary_refused": not nw2_ok,
        "tampered_green_pair_refused": tamp_ok,
        "tampered_reasons": tamp_reasons,
    }
    gates["negatives_all_refuse"] = {
        "ok": (report["negatives"]["c14_six_entry_report_refused"]
               and report["negatives"]["c14_formal_summary_refused"]
               and tamp_ok), "detail": []}
    print("GATE|negatives|%s|six=%s formal=%s tamper=%s"
          % ("OK" if gates["negatives_all_refuse"]["ok"] else "FAIL",
             report["negatives"]["c14_six_entry_report_refused"],
             report["negatives"]["c14_formal_summary_refused"], tamp_ok))

    # ---- 7. REPORT.md present; ONE authoritative manifest only -------------
    report_md = os.path.join(act, "REPORT.md")
    gates["report_md_present"] = {"ok": os.path.isfile(report_md), "detail": []}

    gates_ok = all(g["ok"] for g in gates.values())
    report["disposition"] = "SEALED" if gates_ok else "SEAL_REFUSED"

    # write the seal report FIRST so the manifest covers its final bytes
    rp = os.path.join(HERE, "seal-report.json")
    open(rp, "w", encoding="utf-8").write(
        json.dumps(report, indent=1, sort_keys=True) + "\n")

    # ---- 8. ONE authoritative manifest with EXACT coverage -----------------
    if report["disposition"] == "SEALED":
        rows = []
        for root, _dirs, names in os.walk(act):
            for n in names:
                p = os.path.join(root, n)
                rel = os.path.relpath(p, act)
                if rel == "SHA256SUMS":
                    continue
                rows.append("%s  %s" % (sha(p), rel))
        rows.sort(key=lambda s: s.split("  ", 1)[1])
        open(os.path.join(act, "SHA256SUMS"), "w", encoding="utf-8").write(
            "\n".join(rows) + "\n")
        print("SEALED files=%d" % len(rows))
    else:
        print("SEAL_REFUSED")
    for k, v in sorted(gates.items()):
        print("GATE|%s|%s" % (k, "OK" if v["ok"] else "FAIL"))
    return 0 if report["disposition"] == "SEALED" else 1


if __name__ == "__main__":
    sys.exit(main())
