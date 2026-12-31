#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C19 W3b — FRESH PER-FILE DAFNY VERIFY + AUDIT
TERMINAL-PROCESS-EXIT RECEIPTS.

For EVERY project module of the ACTUAL C19 invoked harness closure (derived,
never prescribed) and for the harness itself, run `dafny verify` and
`dafny audit` SEPARATELY, in an isolated outside-repo scratch copy of that
file's own include closure, and record IMMEDIATELY on each command's
termination: the ACTUAL integer process exit code and completion state, the
source byte length / SHA-256 / git blob / staged identity, argv / cwd / pinned
toolchain, the stdout+stderr digest, the parsed verifier / auditor RESULT (a
result line is NOT a process exit) and the assumption scan.

A command is a SUCCESS only when its ACTUAL exit is 0 AND (verify) 0 errors /
(audit) 0 findings. A nonzero exit, a timeout, a missing result line, a stage
failure or an unobserved exit is NEVER success.

usage: w3b-formal-receipts.py <repo-root> <scratch-root> <outdir>
QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time

REPO = os.path.abspath(sys.argv[1])
SCRATCH = os.path.abspath(sys.argv[2])
OUTDIR = os.path.abspath(sys.argv[3])
V = os.path.join(REPO, "tools", "formal-verification", "verification")
HARNESS = "opd01c9c2c19.pq-question-answer-successor.harness.dfy"
CACHE = os.path.join(SCRATCH, "nix-cache")
NODE_PATH = os.path.join(REPO, "tools", "formal-verification", "node_modules")

os.makedirs(OUTDIR, exist_ok=True)
RUNLOG = os.path.join(OUTDIR, "run.log")


def say(msg):
    with open(RUNLOG, "a", encoding="utf-8") as fh:
        fh.write(msg + "\n")
    print(msg, flush=True)


def closure(root):
    """Derive the ACTUAL include closure reachable from one root file."""
    seen, order = set(), []

    def walk(name):
        if name in seen:
            return
        seen.add(name)
        order.append(name)
        src = os.path.join(V, name)
        if not os.path.isfile(src):
            raise RuntimeError("MISSING_CLOSURE_MEMBER=" + name)
        text = open(src, encoding="utf-8").read()
        for inc in re.findall(r'^include "([^"]+)"', text, re.M):
            walk(inc)

    walk(root)
    return order


def sha256(path):
    return hashlib.sha256(open(path, "rb").read()).hexdigest()


def git_blob(path):
    """The git blob OID (git hash-object semantics) of the source."""
    data = open(path, "rb").read()
    header = ("blob %d\0" % len(data)).encode()
    return hashlib.sha1(header + data).hexdigest()


def staged_identity(relpath):
    """The index entry (mode, blob, stage) or 'ABSENT' when not staged."""
    out = subprocess.run(
        ["git", "ls-files", "-s", "--", relpath],
        cwd=REPO, capture_output=True, text=True,
    )
    line = out.stdout.strip()
    return line if line else "ABSENT"


def run_dafny(cwd, sub, target):
    argv = [
        "nix", "develop", "path:" + os.path.join(REPO, "tools", "formal-verification"),
        "--command", "dafny", sub,
    ]
    if sub == "verify":
        # The C19 successor module composes the frozen C11/C9/C8/C5/C4/C10
        # closure; two of its lemmas (PQ_L4, PQ_L6) exceed Dafny's 30 s default
        # per-lemma limit on the pinned Dafny 4.11.0 / Z3 4.16.0 toolchain.
        # The DEFAULT run produced 2 time-outs (exit 4) — NOT a success and NOT
        # an error in the proof. This explicit, RECORDED limit lets the SAME
        # proof complete; a time-out at this limit would still be a failure.
        argv += ["--verification-time-limit:300"]
    argv.append(target)
    env = dict(os.environ)
    env["XDG_CACHE_HOME"] = CACHE
    env["NODE_PATH"] = NODE_PATH
    # The inherited TMPDIR may point at an ephemeral sandbox directory that no
    # longer exists; Nix needs a real writable temp root for `nix develop`.
    tmproot = os.path.join(SCRATCH, "tmp")
    os.makedirs(tmproot, exist_ok=True)
    env["TMPDIR"] = tmproot
    t0 = time.time()
    proc = subprocess.run(argv, cwd=cwd, env=env, capture_output=True, text=True)
    t1 = time.time()
    text = (proc.stdout or "") + (proc.stderr or "")
    return proc.returncode, text, argv, t0, t1


ASSUME_RX = re.compile(r"\b(assume|axiom|verify\s+false|unproved)\b")


def assumption_scan(text):
    """Scan this command's OUTPUT for assume / axiom / verify-false / unproved."""
    hits = []
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("clinemm formal-verification shell"):
            continue
        if stripped.startswith("dafny:"):
            continue
        if ASSUME_RX.search(stripped):
            hits.append(stripped[:300])
    return hits


def main():
    root_closure = closure(HARNESS)
    say("CLOSURE_COUNT=%d" % len(root_closure))
    for name in root_closure:
        say("CLOSURE_MEMBER=" + name)

    roster = sorted(root_closure)
    results = []
    for name in roster:
        base = name[: -len(".dfy")]
        workdir = os.path.join(SCRATCH, "w3b", base)
        if os.path.isdir(workdir):
            shutil.rmtree(workdir)
        os.makedirs(workdir, exist_ok=True)
        # This file's OWN include closure, staged in its own isolated scratch.
        own = closure(name)
        for member in own:
            shutil.copy2(os.path.join(V, member), os.path.join(workdir, member))
        src = os.path.join(V, name)
        relpath = os.path.relpath(src, REPO)
        closure_set = sorted(own)
        closure_digest = hashlib.sha256(
            "".join("%s:%s\n" % (m, sha256(os.path.join(workdir, m))) for m in closure_set).encode()
        ).hexdigest()

        for sub in ("verify", "audit"):
            code, text, argv, t0, t1 = run_dafny(workdir, sub, name)
            logfile = os.path.join(OUTDIR, "%s.%s.log" % (sub, name))
            with open(logfile, "w", encoding="utf-8") as fh:
                fh.write(text)
            ver = re.search(r"verifier finished with (\d+) verified, (\d+) error", text)
            aud = re.search(r"auditor completed with (\d+) finding", text)
            if sub == "verify":
                verified = int(ver.group(1)) if ver else None
                errors = int(ver.group(2)) if ver else None
                findings = None
            else:
                verified = None
                errors = None
                findings = int(aud.group(1)) if aud else None

            result_line_present = bool(ver) if sub == "verify" else bool(aud)
            if sub == "verify":
                success = code == 0 and errors == 0 and result_line_present
            else:
                success = code == 0 and findings == 0 and result_line_present

            receipt = {
                "file": name,
                "subcommand": sub,
                "argv": argv,
                "cwd": workdir,
                "exitCode": code,
                "resultLinePresent": result_line_present,
                "verified": verified,
                "errors": errors,
                "findings": findings,
                "success": success,
                "sourceBytes": os.path.getsize(src),
                "sourceSha256": sha256(src),
                "sourceGitBlob": git_blob(src),
                "stagedIdentity": staged_identity(relpath),
                "closureCount": len(closure_set),
                "closureSetSha256": closure_digest,
                "stdoutStderrDigest": hashlib.sha256(text.encode()).hexdigest(),
                "startedAtEpoch": int(t0),
                "endedAtEpoch": int(t1),
                "assumptionScanHits": assumption_scan(text),
                "logFile": os.path.basename(logfile),
            }
            results.append(receipt)
            with open(os.path.join(OUTDIR, "%s.%s.json" % (sub, name)), "w", encoding="utf-8") as fh:
                json.dump(receipt, fh, indent=2, sort_keys=True)
            say("W3B|%s|%s|exit=%d|success=%s" % (sub, name, code, success))

    roster_json = {
        "harness": HARNESS,
        "closureCount": len(root_closure),
        "roster": roster,
        "verifyCount": sum(1 for r in results if r["subcommand"] == "verify"),
        "auditCount": sum(1 for r in results if r["subcommand"] == "audit"),
        "allVerifySuccess": all(r["success"] for r in results if r["subcommand"] == "verify"),
        "allAuditSuccess": all(r["success"] for r in results if r["subcommand"] == "audit"),
        "anyAssumptionHit": any(r["assumptionScanHits"] for r in results),
        "results": results,
    }
    with open(os.path.join(OUTDIR, "w3b-roster.json"), "w", encoding="utf-8") as fh:
        json.dump(roster_json, fh, indent=2, sort_keys=True)
    say(
        "W3B_SUMMARY|verify=%d|audit=%d|allVerify=%s|allAudit=%s|assumptionHit=%s"
        % (
            roster_json["verifyCount"],
            roster_json["auditCount"],
            roster_json["allVerifySuccess"],
            roster_json["allAuditSuccess"],
            roster_json["anyAssumptionHit"],
        )
    )
    return 0 if (roster_json["allVerifySuccess"] and roster_json["allAuditSuccess"]) else 1


if __name__ == "__main__":
    sys.exit(main())
