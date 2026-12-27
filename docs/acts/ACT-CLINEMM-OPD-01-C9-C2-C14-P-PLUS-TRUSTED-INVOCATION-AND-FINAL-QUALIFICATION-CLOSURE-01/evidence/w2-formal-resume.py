#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C14 W2.1 — resume the aborted per-file proof run.

The first proof job (cmd_my6c23ckqqhzxqfn) was terminated by the 600s containment
deadline after completing 12 of 17 modules. Its logs are retained verbatim; this
driver reuses ONLY those logs (classifying their provenance honestly and proving
success from the actual verifier/auditor result line), and runs the remaining
modules fresh in the SAME pinned nix environment.

usage: w2-formal-resume.py <out-dir>
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import c14_admission as A  # noqa: E402

VER_RE = re.compile(r"verifier finished with (\d+) verified, (\d+) errors")
AUD_RE = re.compile(r"auditor completed with (\d+) findings")
PRE_ABORT_JOB = "cmd_my6c23ckqqhzxqfn"


def main():
    out_dir = os.path.abspath(sys.argv[1])
    proofs = os.path.join(out_dir, "proofs")
    os.makedirs(proofs, exist_ok=True)
    root = A.repo_root()
    vdir = os.path.join(root, A.V_REL)
    head = A.git(root, "rev-parse", "HEAD").strip()

    c13 = A.c13_helpers()
    reasons = []
    closure = c13.derive_closure(vdir, A.INVOKED_HARNESS_ROOTS, reasons)
    if reasons:
        print("CLOSURE_DERIVATION_FAILED: " + "; ".join(reasons))
        return 1

    scratch = tempfile.mkdtemp(prefix="c14w2resume-", dir="/tmp")
    cache = os.path.join(scratch, "nix-cache")
    os.makedirs(cache, exist_ok=True)
    staged = os.path.join(scratch, "base")
    os.makedirs(staged, exist_ok=True)
    for name in closure:
        shutil.copy2(os.path.join(vdir, name), os.path.join(staged, name))

    def run(sub, target, log_path):
        argv = ["nix", "develop",
                "path:" + os.path.join(root, "tools/formal-verification"),
                "--command", "dafny", sub, target]
        env = dict(os.environ, XDG_CACHE_HOME=cache,
                   NODE_PATH=os.path.join(root,
                                          "tools/formal-verification/node_modules"))
        t0 = time.time()
        proc = subprocess.run(argv, cwd=staged, capture_output=True, text=True,
                              env=env)
        raw = (proc.stdout or "") + (proc.stderr or "")
        with open(log_path, "w", encoding="utf-8") as fh:
            fh.write(raw)
        return {"argv": argv, "exit": proc.returncode, "log": log_path,
                "sha256": A.sha256_bytes(raw.encode()),
                "seconds": round(time.time() - t0, 2)}

    verify, audit = [], []
    for name in closure:
        for sub, bucket, regex in (("verify", verify, VER_RE),
                                   ("audit", audit, AUD_RE)):
            log_path = os.path.join(proofs, "%s.%s.log" % (sub, name))
            if os.path.isfile(log_path) and os.path.getsize(log_path) > 0:
                txt = open(log_path, encoding="utf-8", errors="replace").read()
                m = regex.search(txt)
                bucket.append({
                    "name": name, "log": log_path, "sha256": A.sha256_file(log_path),
                    "provenance": "reused from pre-abort job " + PRE_ABORT_JOB,
                    "resultLine": (m.group(0) if m else ""),
                    "ok": (m is not None and (
                        (sub == "verify" and m.group(2) == "0")
                        or (sub == "audit" and m.group(1) == "0"))),
                })
            else:
                rec = run(sub, name, log_path)
                txt = open(log_path, encoding="utf-8", errors="replace").read()
                m = regex.search(txt)
                rec.update({"name": name, "provenance": "fresh",
                            "resultLine": (m.group(0) if m else ""),
                            "ok": (m is not None and (
                                (sub == "verify" and m.group(2) == "0")
                                or (sub == "audit" and m.group(1) == "0")))})
                bucket.append(rec)
                print("%s|%s|exit=%s|%s" % (sub.upper(), name, rec["exit"],
                                            rec["resultLine"]))
                sys.stdout.flush()

    ver_ok = sum(1 for v in verify if v["ok"])
    aud_ok = sum(1 for a in audit if a["ok"])
    report = {
        "subjectHead": head, "closureCount": len(closure),
        "verifyTotal": len(verify), "verifyOk": ver_ok,
        "auditTotal": len(audit), "auditOk": aud_ok,
        "verify": verify, "audit": audit,
        "note": "12 modules were completed by the pre-abort job; the remaining "
                "modules were executed fresh by this driver at the same HEAD.",
    }
    rp = os.path.join(out_dir, "w2-formal-report.json")
    with open(rp, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=1, sort_keys=True)
        fh.write("\n")
    print("VERIFY_%-s=%d/%d" % ("OK", ver_ok, len(verify)))
    print("AUDIT_OK=%d/%d" % (aud_ok, len(audit)))
    print("W2_FORMAL_REPORT=%s" % rp)
    bad = [x["name"] for x in verify + audit if not x["ok"]]
    print("NON_OK=%s" % ",".join(bad))
    return 0 if (not bad and len(verify) == 17 and len(audit) == 17) else 1


if __name__ == "__main__":
    sys.exit(main())
