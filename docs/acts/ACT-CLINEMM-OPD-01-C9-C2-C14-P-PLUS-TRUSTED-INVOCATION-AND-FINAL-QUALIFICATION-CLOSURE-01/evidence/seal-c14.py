#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C14 W3 — fail-closed seal.

Validates the EXACT receipt <-> context <-> raw <-> verdict pairing of every
admitted C14 run, proves the A12 refusal against the REAL seal routine on a
tampered copy, checks the required gate results, and only then writes a manifest
with exact file coverage (excluding the manifest itself).

usage: seal-c14.py <act-dir>
"""
import json
import os
import sys
import tempfile
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import c14_admission as A  # noqa: E402
import c14_seal as S  # noqa: E402

RUNS = ["w1b-baseline", "w2-replay", "w2-c9-conservation"]


def load(p):
    with open(p, encoding="utf-8") as fh:
        return json.load(fh)


def main():
    act = os.path.abspath(sys.argv[1])
    ev = os.path.join(act, "evidence")
    report = {"runs": {}, "a12": {}, "gates": {}, "manifest": {}}

    # ---- 1. exact pairing for every admitted run --------------------------
    ok_all = True
    for r in RUNS:
        d = os.path.join(ev, r)
        ok, reasons, pairing = S.seal_check(d)
        report["runs"][r] = {"ok": ok, "reasons": reasons, "pairing": pairing}
        ok_all = ok_all and ok
        print("RUN|%s|pairing=%s|%s" % (r, "OK" if ok else "REFUSED", reasons[:3]))

    # ---- 2. A12: tampered GREEN pair refused, no manifest created ---------
    tmp = tempfile.mkdtemp(prefix="c14seal-", dir="/tmp")
    t = os.path.join(tmp, "tampered")
    shutil.copytree(os.path.join(ev, "w1b-baseline"), t)
    with open(os.path.join(t, "expected.raw"), "ab") as fh:
        fh.write(b"\nTAMPERED\n")
    ok_t, reasons_t, _ = S.seal_check(t)
    wok, wreasons, _ = S.write_manifest(t, ["receipt.json", "expected.raw",
                                            "observed.log", "verdict.log"])
    created = os.path.isfile(os.path.join(t, "SEAL_MANIFEST.txt"))
    report["a12"] = {"seal_accepted": ok_t, "reasons": reasons_t[:3],
                     "manifest_written": wok, "manifest_created": created,
                     "pass": (not ok_t and not wok and not created)}
    print("A12|%s|%s" % ("PASS" if report["a12"]["pass"] else "FAIL", reasons_t[:2]))
    shutil.rmtree(tmp, ignore_errors=True)

    # ---- 3. required gate results ----------------------------------------
    w2 = load(os.path.join(ev, "w2-formal", "w2-formal-report.json"))
    mut = load(os.path.join(ev, "w2-mutants", "w2-mutants-report.json"))
    m8 = load(os.path.join(ev, "w2-mutants", "w2-m8-report.json"))["m8"]
    kk = load(os.path.join(ev, "w2-mutants", "w2-k-report.json"))["k"]
    cons = load(os.path.join(ev, "w2-mutants", "w2-conservation-report.json"))["conservation"]
    ctl = load(os.path.join(ev, "controls", "c14-admission-controls.json"))
    rep = load(os.path.join(ev, "w2-replay", "verdict.log"))
    c9v = load(os.path.join(ev, "w2-c9-conservation", "verdict.log"))
    gates = {
        "formalVerify17": {"ok": w2["verifyTotal"] == 17 and w2["verifyOk"] == 17},
        "formalAudit17": {"ok": w2["auditTotal"] == 17 and w2["auditOk"] == 17},
        "mutants6Kills": {"ok": sum(1 for m in mut["mutants"] if m["kill"]) == 6},
        "m8Rejected": {"ok": bool(m8.get("rejected"))},
        "k14Refused": {"ok": all(x["refused"] or x["class"] == "NO_DELTA" for x in kk)},
        "k09ZeroRows": {"ok": next(x for x in kk if x["id"] == "K09")["rowsConsumed"] == 0},
        "controlsAll": {"ok": ctl["passed"] == ctl["total"] and ctl["comparatorDispatches"] == 0},
        "c8Two": {"ok": next(c for c in cons if c["label"] == "C8")["testsPassed"] == 2},
        "c4One": {"ok": next(c for c in cons if c["label"] == "C4")["testsPassed"] == 1},
        "replayGreen": {"ok": rep["status"] == "GREEN" and rep["requiredRows"] == 9
                        and rep["passedFields"] == 216},
        "c9Green": {"ok": c9v["status"] == "GREEN" and c9v["requiredRows"] == 8
                    and c9v["passedFields"] == 134},
    }
    report["gates"] = gates
    gates_ok = all(g["ok"] for g in gates.values())
    for k, v in gates.items():
        print("GATE|%s|%s" % (k, "OK" if v["ok"] else "FAIL"))

    # ---- 4. manifest with exact coverage (no manifest in itself) ---------
    # The report is written FIRST so the manifest covers its final bytes.
    report["disposition"] = ("SEALED" if (ok_all and report["a12"]["pass"] and gates_ok)
                             else "SEAL_REFUSED")
    report_path = os.path.join(HERE, "seal-report.json")
    for _ in range(2):  # second pass captures the fileCount inside the report
        files = []
        for root, _dirs, names in os.walk(act):
            for n in names:
                rel = os.path.relpath(os.path.join(root, n), act)
                if rel == "SEAL_MANIFEST.txt":
                    continue
                files.append(rel)
        files.sort()
        report["manifest"] = {"fileCount": len(files)}
        with open(report_path, "w", encoding="utf-8") as fh:
            json.dump(report, fh, indent=1, sort_keys=True)
            fh.write("\n")
    rows = ["%s  %s" % (A.sha256_file(os.path.join(act, f)), f) for f in files]
    if report["disposition"] == "SEALED":
        with open(os.path.join(act, "SEAL_MANIFEST.txt"), "w", encoding="utf-8") as fh:
            fh.write("\n".join(rows) + "\n")
        print("SEALED files=%d" % len(files))
    else:
        if os.path.isfile(os.path.join(act, "SEAL_MANIFEST.txt")):
            os.remove(os.path.join(act, "SEAL_MANIFEST.txt"))
        print("SEAL_REFUSED")
    print("SEAL_REPORT=%s" % report_path)
    return 0 if report["disposition"] == "SEALED" else 1


if __name__ == "__main__":
    sys.exit(main())