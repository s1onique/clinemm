#!/usr/bin/env python3
"""ACT-C17 W3c — meaningful P- SEMANTIC MUTANTS in external scratch.

For each class N-M1..N-M7 ONE semantic mutation is applied to a byte-exact
scratch copy of the derived 16-file C17 closure (the repo is NEVER touched).
The mutated module is verified explicitly; if the verifier is clean the harness
is rebuilt, the oracle is re-run, and the FROZEN strict comparator judges the
mutated expected rows against the REAL observed raw. A kill is a verifier RED
(lemma failure) or a compiled comparator RED at the intended field. Parse/type/
include/tool failures are NOT kills and are recorded as such.
QUALIFICATION-ONLY; no production or repo formal mutation.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import c17_admission as M  # noqa: E402

A = M.A
REPO = M.ROOT
BUN = os.path.expanduser("~/.bun/bin/bun")
FV = os.path.join(REPO, "tools", "formal-verification")
NODE_PATH = os.path.join(FV, "node_modules")
NIX_CACHE = os.path.join(tempfile.gettempdir(), "c17-nix-cache")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), "c17-w3c-out")
CTX = os.path.join(HERE, "w3a-module-provenance", "c17-positive-baseline-context.json")

C17 = "opd01c9c2c17.p-minus-decision-terminal-successor.dfy"
C11 = "opd01c9c2c11.p-plus-decision-terminal-successor.dfy"
C12 = "opd01c9c2c12.p-plus-executor-admission-successor.dfy"
HARNESS = "opd01c9c2c17.p-minus-decision-terminal-successor.harness.dfy"

MUTANTS = [
    {
        "id": "N-M1-slot-not-consumed", "cls": "N-M1",
        "file": C17,
        "anchor": "(approvalSlot := 0,",
        "repl": "(approvalSlot := p.c9.approvalSlot,",
        "intent": "a matched live NO no longer consumes the live approval slot",
        "field": "approvalSlot",
    },
    {
        "id": "N-M2-resolve-affirmative", "cls": "N-M2",
        "file": C17,
        "anchor": "else C17Obs(ConsumeNo(o.p), ResNo,",
        "repl": "else C17Obs(ConsumeNo(o.p), ResYes,",
        "intent": "a NO is resolved AFFIRMATIVELY (typed resolution collapses)",
        "field": "approved",
    },
    {
        "id": "N-M3-executor-admitted-after-denial", "cls": "N-M3",
        "file": C17,
        "anchor": "C17Obs(M12.ApplyC12(o.p, M11.OpExecutorAdmit()), o.resolution,",
        "repl": ("C17Obs(M12.ApplyC12(o.p, M11.OpExecutorAdmit()).(c9 := "
                 "M12.ApplyC12(o.p, M11.OpExecutorAdmit()).c9.(executor := 1)), "
                 "o.resolution,"),
        "intent": "an attempted executor entry after a resolved denial admits an executor",
        "field": "executor",
    },
    {
        "id": "N-M4-producer-loses-resolution-gate", "cls": "N-M4",
        "file": C17,
        "anchor": "if o.resolution == ResNo && o.deniedProducer == 0 && iter == 1 then",
        "repl": "if o.resolution == ResNo then",
        "intent": "the denial outcome is recorded without the once/iteration gate",
        "field": "deniedOutcome",
    },
    {
        "id": "N-M5-new-dispatch-on-continuation", "cls": "N-M5",
        "file": C17,
        "anchor": ("      C17Obs(M12.ApplyC12(o.p, M11.OpContinuation()), o.resolution,\n"
                   "             o.deniedProducer, o.deniedConsumer, o.deniedIteration,\n"
                   "             o.dispatchStart, o.dispatchSend, o.phaseOnlyTerminalWrites,\n"
                   "             o.settledBranch)"),
        "repl": ("      C17Obs(M12.ApplyC12(o.p, M11.OpContinuation()), o.resolution,\n"
                 "             o.deniedProducer, o.deniedConsumer, o.deniedIteration,\n"
                 "             o.dispatchStart + 1, o.dispatchSend, o.phaseOnlyTerminalWrites,\n"
                 "             o.settledBranch)"),
        "intent": "same-run continuation advances the dispatch counter (new dispatch)",
        "field": "dispatchStart",
    },
    {
        "id": "N-M6-terminal-by-accepted-owner-always", "cls": "N-M6",
        "file": C17,
        "anchor": "M12.ApplyC12(o.p, M11.OpTerminal(occ))",
        "repl": "M12.ApplyC12(o.p, M11.OpTerminal(RunOccA()))",
        "intent": "a foreign/absent terminal occurrence is admitted as the accepted owner",
        "field": "admit",
    },
    {
        "id": "N-M7-duplicate-settlement-allowed", "cls": "N-M7",
        "file": C17,
        "anchor": "if o.p.terminalAdmitted == 0 || o.p.settlements != 0 then o",
        "repl": "if o.p.terminalAdmitted == 0 then o",
        "intent": "a duplicate effective settlement is permitted",
        "field": "settlements",
    },
]


def nix(argv, cwd):
    env = dict(os.environ)
    env["NODE_PATH"] = NODE_PATH
    env["XDG_CACHE_HOME"] = NIX_CACHE
    os.makedirs(NIX_CACHE, exist_ok=True)
    p = subprocess.run(["nix", "develop", "path:" + FV, "--command"] + argv,
                       cwd=cwd, env=env, capture_output=True, text=True)
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def result_line(out):
    for line in out.splitlines():
        if "verifier finished with" in line or "error:" in line and "verified" in line:
            return line.strip()
    return ""


def errors_of(out):
    return [ln.strip() for ln in out.splitlines()
            if ("Error:" in ln or ": Error" in ln) and ln.strip()]


def error_sites(out, path):
    """Map every dafny error to the enclosing lemma/function declaration.

    dafny reports `file(line,col): Error: ...`; the LEMMA that failed is the
    nearest preceding `lemma <name>` in the mutated source. That name is the
    real semantic discriminator.
    """
    with open(path, encoding="utf-8") as fh:
        lines = fh.read().splitlines()
    sites = []
    for ln in out.splitlines():
        m = re.search(r"\((\d+),\d+\):\s*Error", ln)
        if not m:
            continue
        n = int(m.group(1))
        decl = "?"
        for k in range(min(n, len(lines)) - 1, -1, -1):
            mm = re.search(r"^\s*(lemma|function|predicate|method)\s+(\w+)", lines[k])
            if mm:
                decl = mm.group(2)
                break
        sites.append({"line": n, "decl": decl, "message": ln.strip()[:220]})
    return sites


def observed_raw():
    with open(CTX, encoding="utf-8") as fh:
        ctx = json.load(fh)
    return os.path.join(ctx["scratchRoot"], "observed.raw")


def compare(expected_path, observed_path):
    p = subprocess.run([BUN, "run", M.C17_COMP_REL, expected_path, observed_path],
                       cwd=REPO, capture_output=True, text=True)
    txt = (p.stdout or "") + (p.stderr or "")
    verdict = None
    for line in txt.splitlines():
        if line.startswith("OPD01C9C2C17_COMPARATOR_VERDICT|"):
            try:
                verdict = json.loads(line.split("|", 1)[1])
            except Exception:  # noqa: BLE001
                verdict = None
    return p.returncode, verdict


def main():
    os.makedirs(OUT, exist_ok=True)
    scratch = tempfile.mkdtemp(prefix="c17-w3c-", dir=tempfile.gettempdir())
    base = os.path.join(scratch, "baseline")
    os.makedirs(base)
    roster, dreasons = M.derive_closure(os.path.join(REPO, M.V_REL),
                                        M.C17_INVOKED_HARNESS_ROOTS)
    if dreasons:
        raise SystemExit("closure derivation failed: %s" % dreasons)
    for name in roster:
        shutil.copyfile(os.path.join(REPO, M.V_REL, name), os.path.join(base, name))

    results = []
    rc, out = nix(["dafny", "verify", C17], base)
    results.append({"id": "BASELINE-model-verify", "verifyExit": rc,
                    "result": result_line(out), "errors": errors_of(out)[:5],
                    "closureCount": len(roster), "outcome": "BASELINE"})
    obs = observed_raw()

    for mut in MUTANTS:
        rec = {"id": mut["id"], "class": mut["cls"], "file": mut["file"],
               "intent": mut["intent"], "intendedField": mut["field"]}
        d = os.path.join(scratch, mut["id"])
        shutil.copytree(base, d)
        p = os.path.join(d, mut["file"])
        with open(p, encoding="utf-8") as fh:
            src = fh.read()
        rec["baselineSha256"] = hashlib.sha256(src.encode()).hexdigest()
        n = src.count(mut["anchor"])
        rec["anchorOccurrences"] = n
        if n != 1:
            rec["outcome"] = "STAGE_ERROR_ANCHOR_NOT_UNIQUE"
            results.append(rec)
            continue
        mutated = src.replace(mut["anchor"], mut["repl"])
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(mutated)
        rec["mutatedSha256"] = hashlib.sha256(mutated.encode()).hexdigest()
        rec["changedBytes"] = len(mutated) - len(src)
        rc, out = nix(["dafny", "verify", mut["file"]], d)
        rec["verifyExit"] = rc
        rec["verifyResult"] = result_line(out)
        sites = error_sites(out, p)
        rec["verifySites"] = sites[:8]
        rec["verifyErrors"] = errors_of(out)[:6]
        if rc != 0:
            lemmas = sorted({s["decl"] for s in sites if s["decl"].startswith(
                ("C17_L", "C11_L", "C12_L", "C9_", "C10_", "C8_", "C5_", "C4_"))})
            rec["failedLemmas"] = lemmas
            if lemmas:
                rec["outcome"] = "KILLED_AT_PROOF"
                rec["discriminator"] = lemmas
            else:
                rec["outcome"] = "VERIFY_FAILED_NON_SEMANTIC"
                rec["discriminator"] = [s["decl"] for s in sites][:5] or rec["verifyErrors"][:3]
            results.append(rec)
            continue
        rc2, _ = nix(["dafny", "build", "--target:js", "-o",
                      os.path.join(d, "oracle"), HARNESS], d)
        rec["buildExit"] = rc2
        oracle = os.path.join(d, "oracle.js")
        if rc2 != 0 or not os.path.isfile(oracle):
            rec["outcome"] = "BUILD_FAILED_NOT_A_KILL"
            results.append(rec)
            continue
        rc3, out3 = nix(["node", oracle], d)
        rec["oracleExit"] = rc3
        exp_p = os.path.join(OUT, mut["id"] + ".expected.raw")
        with open(exp_p, "w", encoding="utf-8") as fh:
            fh.write(out3)
        rc4, verdict = compare(exp_p, obs)
        rec["comparatorExit"] = rc4
        rec["comparatorOk"] = bool(verdict and verdict.get("ok"))
        rec["mismatchFields"] = (verdict or {}).get("mismatchFields")
        rec["problems"] = (verdict or {}).get("problems", [])[:3]
        rec["perRowMismatches"] = {k: v for k, v in
                                   ((verdict or {}).get("perRowMismatches") or {}).items() if v}
        rec["outcome"] = ("KILLED_AT_COMPILED"
                          if (verdict and verdict.get("ok") is False) else "SURVIVED")
        results.append(rec)

    summary = {"closureCount": len(roster), "mutantCount": len(MUTANTS),
               "scratch": scratch, "results": results}
    with open(os.path.join(OUT, "w3c-mutants-summary.json"), "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2, sort_keys=True)
    print("OPD01C9C2C17_W3C_MUTANTS|" + json.dumps(
        [{"id": r["id"], "outcome": r.get("outcome"),
          "verifyExit": r.get("verifyExit"), "comparatorExit": r.get("comparatorExit")}
         for r in results], sort_keys=True))
    bad = ("SURVIVED", "VERIFY_FAILED_NON_SEMANTIC", "BUILD_FAILED_NOT_A_KILL",
           "STAGE_ERROR_ANCHOR_NOT_UNIQUE")
    survivors = [r["id"] for r in results if r.get("outcome") in bad]
    return 0 if not survivors else 1


if __name__ == "__main__":
    sys.exit(main())
