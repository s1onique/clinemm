#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C14 W2.3-5 driver (qualification-only).

Subcommands:
  mutants <out-dir> [M1..M7]  model-level semantic mutants: unique-anchor
                              substitution in the C11 P+ model + explicit
                              `dafny verify <mutated model>` (fail-closed kill
                              classification, tool failures are NOT kills)
  m8 <out-dir>                compiled harness negative: harness settlement
                              boundary not exercised -> build -> node -> frozen
                              comparator must REJECT
  k <out-dir>                 K01..K14 controls: transformed witness raw run
                              through the FROZEN C11 comparator (diagnostic,
                              never a qualified positive)
  conservation <out-dir>      C8 focused witness (2) and C4 P+ witness (1)

usage: w2-mutants.py <sub> <out-dir> [ids...]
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

C11_MODEL = "opd01c9c2c11.p-plus-decision-terminal-successor.dfy"
C11_HARNESS = "opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy"

MUTANTS = {
    "M1": ("live-slot guard removed from OpDecisionYes",
           "if o.c9.approvalSlot == 0 then o", "if false then o"),
    "M5": ("owner equality removed from OpTerminal condition",
           "if occ == C5.OwnerOcc(o.c9.comp) && occ != 0 then", "if occ != 0 then"),
    "M2": ("duplicate consumption: slot not cleared by the resolve",
           "approvalSlot := 0,", "approvalSlot := o.c9.approvalSlot,"),
    "M4": ("spurious extra committed write on the same-run continuation",
           "emitted := o.c9.emitted + 1,",
           "emitted := o.c9.emitted + 1, normWrites := o.c9.normWrites + 1,"),
    "M6": ("wrong terminal phase mapping (yield branch -> streaming)",
           "phase := PhaseAwaitingFollowup(),", "phase := M9.PhaseStreaming(),"),
    "M7": ("duplicate effective settlement multiplicity",
           "o.terminalRejected, 1, o.settledWlog + [WTerminalYield()])",
           "o.terminalRejected, 2, o.settledWlog + [WTerminalYield()])"),
}

BAD_TOOL = re.compile(
    r"resolution failed|Resolution failed|syntax error|ParserException"
    r"|is not a|does not exist|Unable to|Error: Cannot|unresolved identifier"
    r"|timed out|time limit|Permission denied|No such file|command not found")
SUM_RE = re.compile(r"verifier finished with (\d+) verified, (\d+) error")


def classify(log_text, code):
    if BAD_TOOL.search(log_text):
        return "INVALID_TOOL_FAILURE"
    m = SUM_RE.search(log_text)
    if m is None:
        return "UNCLASSIFIED_NO_SUMMARY"
    if int(m.group(2)) > 0:
        return "PROOF_KILL"
    return "SURVIVED_EQUIVALENT" if code == 0 else "SURVIVED_NONZERO"


class Env:
    def __init__(self, out_dir):
        self.out = os.path.abspath(out_dir)
        os.makedirs(self.out, exist_ok=True)
        self.root = A.repo_root()
        self.vdir = os.path.join(self.root, A.V_REL)
        self.head = A.git(self.root, "rev-parse", "HEAD").strip()
        self.scratch = tempfile.mkdtemp(prefix="c14w2mut-", dir="/tmp")
        self.cache = os.path.join(self.scratch, "nix-cache")
        os.makedirs(self.cache, exist_ok=True)
        reasons = []
        self.closure = A.c13_helpers().derive_closure(
            self.vdir, A.INVOKED_HARNESS_ROOTS, reasons)
        if reasons:
            raise SystemExit("CLOSURE_DERIVATION_FAILED: " + "; ".join(reasons))

    def stage(self, dest):
        os.makedirs(dest, exist_ok=True)
        for n in self.closure:
            shutil.copy2(os.path.join(self.vdir, n), os.path.join(dest, n))
        return dest

    def dafny(self, cwd, log_path, *args):
        argv = ["nix", "develop",
                "path:" + os.path.join(self.root, "tools/formal-verification"),
                "--command", "dafny", *args]
        env = dict(os.environ, XDG_CACHE_HOME=self.cache,
                   NODE_PATH=os.path.join(self.root,
                                          "tools/formal-verification/node_modules"))
        proc = subprocess.run(argv, cwd=cwd, capture_output=True, text=True, env=env)
        raw = (proc.stdout or "") + (proc.stderr or "")
        with open(log_path, "w", encoding="utf-8") as fh:
            fh.write(raw)
        return proc.returncode, raw

    def node(self, cwd, js, out_path):
        argv = ["nix", "develop",
                "path:" + os.path.join(self.root, "tools/formal-verification"),
                "--command", "node", js]
        env = dict(os.environ, XDG_CACHE_HOME=self.cache,
                   NODE_PATH=os.path.join(self.root,
                                          "tools/formal-verification/node_modules"))
        proc = subprocess.run(argv, cwd=cwd, capture_output=True, text=True, env=env)
        raw = (proc.stdout or "") + (proc.stderr or "")
        with open(out_path, "w", encoding="utf-8") as fh:
            fh.write(raw)
        return proc.returncode, raw


def mutate_file(path, old, new):
    s = open(path, encoding="utf-8").read()
    c = s.count(old)
    if c != 1:
        return "MUTATION_ANCHOR_COUNT=%d" % c
    open(path, "w", encoding="utf-8").write(s.replace(old, new))
    return None


def run_mutants(env, ids):
    rows = []
    base_sha = A.sha256_file(os.path.join(env.vdir, C11_MODEL))
    for mid in ids:
        desc, old, new = MUTANTS[mid]
        d = os.path.join(env.scratch, "mut", mid)
        env.stage(d)
        err = mutate_file(os.path.join(d, C11_MODEL), old, new)
        if err:
            rows.append({"id": mid, "desc": desc, "class": "ANCHOR_FAIL",
                         "detail": err, "kill": False})
            continue
        msha = A.sha256_file(os.path.join(d, C11_MODEL))
        rec = {"id": mid, "desc": desc, "edit": {"old": old, "new": new},
               "mutSha256": msha, "baseSha256": base_sha,
               "changed": msha != base_sha}
        if msha == base_sha:
            rec.update({"class": "NO_DELTA", "kill": False})
            rows.append(rec)
            continue
        code, raw = env.dafny(d, os.path.join(d, "verify.log"), "verify", C11_MODEL)
        cls = classify(raw, code)
        rec.update({"verifyExit": code, "class": cls,
                    "kill": cls == "PROOF_KILL",
                    "resultLine": next((l.strip() for l in raw.splitlines()
                                        if "verifier finished" in l), ""),
                    "firstError": next((l.strip()[:200] for l in raw.splitlines()
                                        if "Error:" in l), "")})
        rows.append(rec)
        print("%s|%s|exit=%s|%s" % (mid, cls, code, rec["resultLine"]))
        sys.stdout.flush()
    return rows


def run_m8(env):
    d = os.path.join(env.scratch, "mut", "M8")
    env.stage(d)
    err = mutate_file(os.path.join(d, C11_HARNESS),
                      "M.Pos08_Settled()", "M.Pos07_Terminal()")
    if err:
        return {"id": "M8", "class": "ANCHOR_FAIL", "detail": err, "rejected": False}
    rec = {"id": "M8",
           "desc": "compiled harness does not exercise the settlement boundary",
           "mutSha256": A.sha256_file(os.path.join(d, C11_HARNESS))}
    v, raw = env.dafny(d, os.path.join(d, "harness-verify.log"), "verify", C11_HARNESS)
    rec["harnessVerifyExit"] = v
    rec["harnessVerifyLine"] = next((l.strip() for l in raw.splitlines()
                                     if "verifier finished" in l), "")
    b, braw = env.dafny(d, os.path.join(d, "build.log"), "build", "--target:js",
                        "-o", os.path.join(d, "m8p"), C11_HARNESS)
    rec["buildExit"] = b
    if b != 0:
        rec.update({"class": "BUILD_FAILED", "rejected": False})
        return rec
    r, oraw = env.node(d, os.path.join(d, "m8p.js"),
                       os.path.join(env.out, "m8_expected_mut.raw"))
    rec["runExit"] = r
    baseline_obs = os.path.join(HERE, "w1b-baseline", "observed.log")
    bun = os.path.join(os.path.expanduser("~"), ".bun/bin/bun")
    comp = os.path.join(env.root, A.C11_COMP_REL)
    argv = [bun, comp, os.path.join(env.out, "m8_expected_mut.raw"), baseline_obs]
    proc = subprocess.run(argv, cwd=env.root, capture_output=True, text=True)
    out = (proc.stdout or "") + (proc.stderr or "")
    with open(os.path.join(env.out, "m8_comparator.log"), "w", encoding="utf-8") as fh:
        fh.write(out)
    rec.update({"comparatorArgv": argv, "comparatorExit": proc.returncode,
                "comparatorOutputHead": out[:400],
                "rejected": proc.returncode != 0})
    rec["class"] = "COMPILED_SEMANTIC_MISMATCH" if proc.returncode != 0 else "ACCEPTED"
    return rec


K_IDS = ["K01", "K02", "K03", "K04", "K05", "K06", "K07", "K08", "K09",
         "K10", "K11", "K12", "K13", "K14"]


def run_k(env):
    """K01..K14: transformed witness raw -> FROZEN comparator (diagnostic)."""
    rows = []
    xform = os.path.join(
        env.root,
        "docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C12-P-PLUS-SEMANTIC-MUTATION-AND-EXACT-QUALIFICATION-CLOSURE-01/evidence/xform-c12.py")
    base_exp = os.path.join(HERE, "w1b-baseline", "expected.raw")
    base_obs = os.path.join(HERE, "w1b-baseline", "observed.log")
    bun = os.path.join(os.path.expanduser("~"), ".bun/bin/bun")
    comp = os.path.join(env.root, A.C11_COMP_REL)
    kdir = os.path.join(env.out, "k")
    os.makedirs(kdir, exist_ok=True)
    for kid in K_IDS:
        out_obs = os.path.join(kdir, "observed.%s.log" % kid)
        x = subprocess.run([sys.executable, xform, base_obs, out_obs, kid],
                           capture_output=True, text=True)
        changed = "CHANGED=yes" in (x.stdout or "")
        rec = {"id": kid, "transform": (x.stdout or "").strip(),
               "inputChanged": changed,
               "inputSha256": A.sha256_file(out_obs) if os.path.isfile(out_obs) else ""}
        if not changed:
            rec.update({"class": "NO_DELTA", "refused": False})
            rows.append(rec)
            continue
        proc = subprocess.run([bun, comp, base_exp, out_obs], cwd=env.root,
                              capture_output=True, text=True)
        raw = (proc.stdout or "") + (proc.stderr or "")
        with open(os.path.join(kdir, "verdict.%s.log" % kid), "w", encoding="utf-8") as fh:
            fh.write(raw)
        rows_consumed = 0
        detail = ""
        try:
            v = json.loads(raw[raw.index("{"):])
            rows_consumed = int(v.get("executedRows", 0))
            detail = ";".join(v.get("problems", [])[:2])
        except Exception:  # noqa: BLE001
            detail = raw[:200]
        rec.update({"comparatorExit": proc.returncode,
                    "refused": proc.returncode != 0,
                    "rowsConsumed": rows_consumed, "detail": detail})
        rec["class"] = "REFUSED" if rec["refused"] else "ACCEPTED"
        rows.append(rec)
        print("%s|%s|exit=%s|rows=%s|%s" % (kid, rec["class"], proc.returncode,
                                            rows_consumed, detail[:80]))
        sys.stdout.flush()
    return rows


def run_conservation(env):
    """C8 focused witness (2 tests) and C4 P+ witness (1 test)."""
    bun = os.path.join(os.path.expanduser("~"), ".bun/bin/bun")
    tests = {
        "C8": "apps/vscode/src/sdk/__tests__/opd01c9c2c8.registered-transport-and-bound-start-correspondence.test.ts",
        "C4": "apps/vscode/src/sdk/__tests__/opd01c9c2c4.p-interaction-correspondence.test.ts",
    }
    rows = []
    for label, test in tests.items():
        logp = os.path.join(env.out, "conservation.%s.log" % label)
        argv = [bun, "x", "vitest", "run", "--root", "apps/vscode", test]
        proc = subprocess.run(argv, cwd=env.root, capture_output=True, text=True)
        raw = (proc.stdout or "") + (proc.stderr or "")
        with open(logp, "w", encoding="utf-8") as fh:
            fh.write(raw)
        m = re.search(r"Tests\s+(\d+) passed \((\d+)\)", raw)
        mf = re.search(r"Test Files\s+(\d+) passed", raw)
        rows.append({"label": label, "test": test, "argv": argv,
                     "exit": proc.returncode, "log": logp,
                     "testsPassed": int(m.group(1)) if m else 0,
                     "testsTotal": int(m.group(2)) if m else 0,
                     "filesPassed": int(mf.group(1)) if mf else 0,
                     "green": proc.returncode == 0 and m is not None})
        print("%s|exit=%s|tests=%s|files=%s" % (label, proc.returncode,
                                                m.group(0) if m else "?",
                                                mf.group(0) if mf else "?"))
        sys.stdout.flush()
    return rows


def main():
    sub, out_dir = sys.argv[1], sys.argv[2]
    env = Env(out_dir)
    report = {"subjectHead": env.head, "sub": sub, "closureCount": len(env.closure)}
    rc = 0
    if sub == "mutants":
        ids = sys.argv[3:] or ["M1", "M5", "M2", "M4", "M6", "M7"]
        report["mutants"] = run_mutants(env, ids)
        rc = 0 if all(r["kill"] for r in report["mutants"]) else 1
    elif sub == "m8":
        report["m8"] = run_m8(env)
        rc = 0 if report["m8"].get("rejected") else 1
    elif sub == "k":
        report["k"] = run_k(env)
        rc = 0 if all(r["refused"] or r["class"] == "NO_DELTA"
                      for r in report["k"]) else 1
    elif sub == "conservation":
        report["conservation"] = run_conservation(env)
        rc = 0 if all(r["green"] for r in report["conservation"]) else 1
    else:
        raise SystemExit("unknown subcommand " + sub)
    rp = os.path.join(env.out, "w2-%s-report.json" % sub)
    with open(rp, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=1, sort_keys=True)
        fh.write("\n")
    print("REPORT=%s" % rp)
    return rc


if __name__ == "__main__":
    sys.exit(main())