#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C19 W3c — meaningful Pq SEMANTIC MUTANTS in scratch.

For each class PQ-M1..PQ-M7 (with distinct subvariants) ONE semantic mutation is
applied to a byte-exact scratch copy of the derived 15-file C19 closure (the
repo is NEVER touched). The mutated C19 successor module is verified explicitly
with the real `dafny verify`. If the verifier is clean the harness is rebuilt,
the oracle is re-run under the pinned Node, and the FROZEN strict comparator
judges the mutated expected rows against the REAL observed raw.

A kill is a verifier RED (named PQ_L* lemma failure) or a compiled comparator
RED. Parse/type/include/tool failures are NOT kills and are recorded as such.
A proof kill is NEVER reported as a compiled kill.

usage: w3c-mutants-c19.py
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
REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
BUN = os.path.expanduser("~/.bun/bin/bun")
FV = os.path.join(REPO, "tools", "formal-verification")
V = os.path.join(FV, "verification")
NODE_PATH = os.path.join(FV, "node_modules")
CACHE = os.path.join(tempfile.gettempdir(), "c19-w3c-nix-cache")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "w3c")
HARNESS = "opd01c9c2c19.pq-question-answer-successor.harness.dfy"
C19 = "opd01c9c2c19.pq-question-answer-successor.dfy"
COMP = "tools/formal-verification/verification/opd01c9c2c19.pq-correspondence-comparator.ts"
OBSERVED = os.path.join(HERE, "w2-observed.raw")
VERDICT_PREFIX = "OPD01C9C2C19_COMPARATOR_VERDICT|"

MUTANTS = [
    {
        "id": "PQ-M1a-publish-before-install", "cls": "PQ-M1",
        "anchor": "o.askSlot != 1 || o.askPublished != 0 then o",
        "repl": "o.askPublished != 0 then o",
        "intent": "the ask is published without the resolver installed",
    },
    {
        "id": "PQ-M1b-wait-counted-as-settlement", "cls": "PQ-M1",
        "anchor": "(a conservation predicate, not a transition).\n      o",
        "repl": ("(a conservation predicate, not a transition).\n"
                 "      C19Obs(o.p.(settlements := 1), o.askSlot, o.askPublished,\n"
                 "             o.feedbackPublished, o.askResolutions, o.resolvedAnswer,\n"
                 "             o.consumerMatch, o.approvalRequests, o.approvalResolutions,\n"
                 "             o.askToolCalls, o.askToolOutcomes, o.anchorPresent,\n"
                 "             o.phaseOnlyTerminalWrites, BranchOrdinary(),\n"
                 "             o.dispatchStart, o.dispatchSend)"),
        "intent": "the interactive question wait is counted as an effective settlement",
    },
    {
        "id": "PQ-M2a-resolve-without-live-question", "cls": "PQ-M2",
        "anchor": "o.askSlot != 0 || o.feedbackPublished != 1 || o.askResolutions != 0",
        "repl": "o.askResolutions != 0",
        "intent": "an answer is resolved with no consumed question slot",
    },
    {
        "id": "PQ-M2b-slot-not-consumed", "cls": "PQ-M2",
        "anchor": "                  0, o.askPublished, o.feedbackPublished + 1, 0,",
        "repl": "                  1, o.askPublished, o.feedbackPublished + 1, 0,",
        "intent": "a consumed live question slot is NOT cleared",
    },
    {
        "id": "PQ-M2c-duplicate-actual-resolution", "cls": "PQ-M2",
        "anchor": ("      if o.askSlot != 0 || o.feedbackPublished != 1 || o.askResolutions != 0\n"
                   "         || answerText == \"\" then o\n"
                   "      else C19Obs(o.p, o.askSlot, o.askPublished, o.feedbackPublished, 1,"),
        "repl": ("      if o.askSlot != 0 || o.feedbackPublished != 1\n"
                 "         || answerText == \"\" then o\n"
                 "      else C19Obs(o.p, o.askSlot, o.askPublished, o.feedbackPublished,\n"
                 "                  o.askResolutions + 1,"),
        "intent": "the same question can be resolved more than once",
    },
    {
        "id": "PQ-M3a-text-answer-as-matched-approval", "cls": "PQ-M3",
        "anchor": "SetWrite(o.p, WResolveQuestion(), PhaseStreaming())",
        "repl": "SetWrite(o.p.(decisionApproved := true), WResolveQuestion(), PhaseStreaming())",
        "intent": "an ordinary text answer sets the matched command-approval decision",
    },
    {
        "id": "PQ-M3b-executor-admitted-without-approval", "cls": "PQ-M3",
        "anchor": "WithPq(o, M11.ApplyC11(o.p, M11.OpExecutorAdmit()))",
        "repl": "WithPq(o, o.p.(c9 := o.p.c9.(executor := 1)))",
        "intent": "a command executor is admitted without a matched approval",
    },
    {
        "id": "PQ-M4a-consumed-answer-extra-send", "cls": "PQ-M4",
        "anchor": ("false, o.phaseOnlyTerminalWrites, o.settledBranch,\n"
                   "                  o.dispatchStart, o.dispatchSend)"),
        "repl": ("false, o.phaseOnlyTerminalWrites, o.settledBranch,\n"
                 "                  o.dispatchStart, o.dispatchSend + 1)"),
        "intent": "the consumed question branch performs an extra host send",
    },
    {
        "id": "PQ-M4b-continuation-reactivates-owner", "cls": "PQ-M4",
        "anchor": "WithPq(o, M11.ApplyC11(o.p, M11.OpContinuation()))",
        "repl": "WithPq(o, M11.StepC9(o.p, M9.OpActivateInitTask(true)))",
        "intent": "the same-run continuation re-activates the owner (generation change)",
    },
    {
        "id": "PQ-M5a-prelude-write-dropped", "cls": "PQ-M5",
        "anchor": ("else C19Obs(SetWrite(o.p, WPreludeWrite(), PhaseStreaming()),\n"
                   "                  1, o.askPublished, o.feedbackPublished, 0, o.resolvedAnswer,"),
        "repl": ("else C19Obs(o.p,\n"
                 "                  1, o.askPublished, o.feedbackPublished, 0, o.resolvedAnswer,"),
        "intent": "the canonical controller prelude write is dropped",
    },
    {
        "id": "PQ-M5b-interactive-write-terminal-authority", "cls": "PQ-M5",
        "anchor": "SetWrite(o.p, WPublishQuestion(), PhaseAwaitingFollowup())",
        "repl": "SetWrite(o.p.(settlements := 1), WPublishQuestion(), PhaseAwaitingFollowup())",
        "intent": "the interactive ask-publication write gains terminal authority",
    },
    {
        "id": "PQ-M6a-outcome-before-resolution", "cls": "PQ-M6",
        "anchor": "if o.askResolutions != 1 || o.askToolOutcomes != 0 then o",
        "repl": "if o.askToolOutcomes != 0 then o",
        "intent": "the tool outcome is produced before any matching resolution",
    },
    {
        "id": "PQ-M6b-answer-value-corrupted", "cls": "PQ-M6",
        "anchor": "ResolvedText(answerText)",
        "repl": "ResolvedText(\"corrupted\")",
        "intent": "the resolved answer value is lost/corrupted",
    },
    {
        "id": "PQ-M6c-consumer-accepts-any-outcome", "cls": "PQ-M6",
        "anchor": ("(if o.resolvedAnswer == ResolvedText(consumedText)\n"
                   "                      && consumedText != \"\" then ConsumerCorrelated()\n"
                   "                   else ConsumerMismatch())"),
        "repl": "ConsumerCorrelated()",
        "intent": "the consumer accepts an uncorrelated/missing outcome as correlated",
    },
    {
        "id": "PQ-M7a-foreign-terminal-admitted", "cls": "PQ-M7",
        "anchor": "WithPq(o, M11.ApplyC11(o.p, M11.OpTerminal(occ)))",
        "repl": "WithPq(o, M11.ApplyC11(o.p, M11.OpTerminal(RunOccA())))",
        "intent": "a foreign terminal occurrence is admitted as the accepted owner",
    },
    {
        "id": "PQ-M7b-duplicate-settlement-allowed", "cls": "PQ-M7",
        "anchor": ("if o.p.terminalAdmitted == 0 || o.p.settlements != 0 then o\n"
                   "      else C19Obs(M11.ApplyC11(o.p, M11.OpSettle()),"),
        "repl": ("if o.p.terminalAdmitted == 0 then o\n"
                 "      else C19Obs(o.p.(settlements := o.p.settlements + 1),"),
        "intent": "a duplicate effective terminal settlement is permitted",
    },
]


def nix(argv, cwd):
    env = dict(os.environ)
    env["NODE_PATH"] = NODE_PATH
    env["XDG_CACHE_HOME"] = CACHE
    os.makedirs(CACHE, exist_ok=True)
    tmp = os.path.join(tempfile.gettempdir(), "c19-w3c-tmp")
    os.makedirs(tmp, exist_ok=True)
    env["TMPDIR"] = tmp
    p = subprocess.run(["nix", "develop", "path:" + FV, "--command"] + argv,
                       cwd=cwd, env=env, capture_output=True, text=True)
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def result_line(out):
    for line in out.splitlines():
        if "verifier finished with" in line:
            return line.strip()
    return ""


def errors_of(out):
    return [ln.strip() for ln in out.splitlines() if "Error:" in ln and ln.strip()]


def error_sites(out, path):
    with open(path, encoding="utf-8") as fh:
        lines = fh.read().splitlines()
    sites = []
    for ln in out.splitlines():
        m = re.search(r"\((\d+),\d+\):\s*(?:Error|Related location)", ln)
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


def closure(root):
    seen, order = set(), []

    def walk(name):
        if name in seen:
            return
        seen.add(name)
        order.append(name)
        text = open(os.path.join(V, name), encoding="utf-8").read()
        for inc in re.findall(r'^include "([^"]+)"', text, re.M):
            walk(inc)

    walk(root)
    return order


def compare(expected_path, observed_path):
    p = subprocess.run([BUN, "run", COMP, expected_path, observed_path],
                       cwd=REPO, capture_output=True, text=True)
    txt = (p.stdout or "") + (p.stderr or "")
    verdict = None
    for line in txt.splitlines():
        if line.startswith(VERDICT_PREFIX):
            verdict = {}
            for seg in line[len(VERDICT_PREFIX):].split("|"):
                k, _, v = seg.partition("=")
                verdict[k] = v
    return p.returncode, verdict


def main():
    os.makedirs(OUT, exist_ok=True)
    # Optional CLI selection (comma-separated mutant ids) so a long campaign can
    # be executed in bounded chunks; results are merged into the SAME summary.
    only = None
    if len(sys.argv) > 1 and sys.argv[1].strip():
        only = {a.strip() for a in sys.argv[1].split(",") if a.strip()}
    summary_path = os.path.join(OUT, "w3c-mutants-summary.json")
    prior = {}
    if only is not None and os.path.isfile(summary_path):
        prev = json.load(open(summary_path, encoding="utf-8"))
        prior = {r["id"]: r for r in prev.get("results", [])}
    scratch = tempfile.mkdtemp(prefix="c19-w3c-", dir=tempfile.gettempdir())
    base = os.path.join(scratch, "baseline")
    os.makedirs(base)
    roster = closure(HARNESS)
    for name in roster:
        shutil.copyfile(os.path.join(V, name), os.path.join(base, name))
    results = []

    def persist():
        """Write the summary INCREMENTALLY so a killed run keeps its evidence."""
        merged = {}
        for r in results:
            merged[r["id"]] = r
        for mid, rec in prior.items():
            merged.setdefault(mid, rec)
        ordered = [merged[k] for k in merged]
        summary = {"closureCount": len(roster), "mutantCount": len(MUTANTS),
                   "scratch": scratch, "results": ordered}
        with open(summary_path, "w", encoding="utf-8") as fh:
            json.dump(summary, fh, indent=2, sort_keys=True)

    if "BASELINE-model-verify" in prior:
        results.append(prior["BASELINE-model-verify"])
    else:
        rc, out = nix(["dafny", "verify", "--verification-time-limit:300", C19], base)
        base_rec = {"id": "BASELINE-model-verify", "verifyExit": rc,
                    "result": result_line(out), "errors": errors_of(out)[:5],
                    "closureCount": len(roster), "outcome": "BASELINE"}
        results.append(base_rec)
        print("BASELINE", rc, base_rec["result"], flush=True)
        persist()

    for mut in MUTANTS:
        if only is not None and mut["id"] not in only:
            if mut["id"] in prior:
                results.append(prior[mut["id"]])
            continue
        rec = {"id": mut["id"], "class": mut["cls"], "intent": mut["intent"]}

        def add(record):
            results.append(record)
            persist()

        d = os.path.join(scratch, mut["id"])
        shutil.copytree(base, d)
        p = os.path.join(d, C19)
        src = open(p, encoding="utf-8").read()
        rec["baselineSha256"] = hashlib.sha256(src.encode()).hexdigest()
        n = src.count(mut["anchor"])
        rec["anchorOccurrences"] = n
        if n != 1:
            rec["outcome"] = "STAGE_ERROR_ANCHOR_NOT_UNIQUE"
            add(rec)
            print(mut["id"], rec["outcome"], flush=True)
            continue
        mutated = src.replace(mut["anchor"], mut["repl"])
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(mutated)
        rec["mutatedSha256"] = hashlib.sha256(mutated.encode()).hexdigest()
        rc, out = nix(["dafny", "verify", "--verification-time-limit:300", C19], d)
        rec["verifyExit"] = rc
        rec["verifyResult"] = result_line(out)
        sites = error_sites(out, p)
        rec["verifySites"] = sites[:8]
        rec["verifyErrors"] = errors_of(out)[:6]
        if rc != 0:
            lemmas = sorted({s["decl"] for s in sites
                             if s["decl"].startswith(("PQ_L", "C11_L", "C19_"))})
            rec["failedLemmas"] = lemmas
            if lemmas:
                rec["outcome"] = "KILLED_AT_PROOF"
                rec["discriminator"] = lemmas
            else:
                rec["outcome"] = "VERIFY_FAILED_NON_SEMANTIC"
                rec["discriminator"] = [s["decl"] for s in sites][:5] or rec["verifyErrors"][:3]
            add(rec)
            print(mut["id"], rec["outcome"], rec.get("discriminator"), flush=True)
            continue
        rc2, out2 = nix(["dafny", "build", "--target:js", "-o",
                         os.path.join(d, "oracle"), HARNESS], d)
        rec["buildExit"] = rc2
        oracle = os.path.join(d, "oracle.js")
        if rc2 != 0 or not os.path.isfile(oracle):
            rec["outcome"] = "BUILD_FAILED_NOT_A_KILL"
            add(rec)
            print(mut["id"], rec["outcome"], flush=True)
            continue
        rc3, out3 = nix(["node", oracle], d)
        rec["oracleExit"] = rc3
        exp_p = os.path.join(OUT, mut["id"] + ".expected.raw")
        with open(exp_p, "w", encoding="utf-8") as fh:
            fh.write(out3)
        rc4, verdict = compare(exp_p, OBSERVED)
        rec["comparatorExit"] = rc4
        rec["comparatorOk"] = (verdict or {}).get("ok")
        rec["comparatorReason"] = (verdict or {}).get("reason")
        rec["outcome"] = ("KILLED_AT_COMPILED"
                          if (verdict and verdict.get("ok") == "false") else "SURVIVED")
        add(rec)
        print(mut["id"], rec["outcome"], rec.get("comparatorReason"), flush=True)

    persist()
    summary = {"closureCount": len(roster), "mutantCount": len(MUTANTS),
               "scratch": scratch, "results": results}
    print("OPD01C9C2C19_W3C_MUTANTS|" + json.dumps(
        [{"id": r["id"], "outcome": r.get("outcome"),
          "verifyExit": r.get("verifyExit"),
          "comparatorExit": r.get("comparatorExit")} for r in results], sort_keys=True))
    bad = ("SURVIVED", "VERIFY_FAILED_NON_SEMANTIC", "BUILD_FAILED_NOT_A_KILL",
           "STAGE_ERROR_ANCHOR_NOT_UNIQUE")
    survivors = [r["id"] for r in results if r.get("outcome") in bad]
    return 0 if not survivors else 1


if __name__ == "__main__":
    sys.exit(main())





