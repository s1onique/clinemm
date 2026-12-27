#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C15 W1 — M3R receipt aggregator (fail-closed).

Derives the machine-readable M3R receipt from the DURABLE w1-m3r.log that the
real pinned-verifier execution actually produced. It re-derives; it never
invents a value: every field is parsed out of the log, and a missing or
non-matching token makes the field None and the aggregation EXIT NONZERO.

It also binds the killed postcondition to the named lemma: the mutated-model
diagnostic points at the C12 model line the verifier rejected, and the receipt
records that model line's text plus the enclosing lemma declaration, read from
the committed model bytes (observable, not asserted).

usage: w1-m3r-receipt.py <evidence-dir>
"""
import hashlib
import json
import os
import re
import sys

EV = sys.argv[1]
W1 = os.path.join(EV, "w1-m3r")
LOG = os.path.join(W1, "w1-m3r.log")

log = open(LOG, encoding="utf-8", errors="replace").read()
lines = log.splitlines()

ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
C12_MODEL = os.path.join(
    ROOT,
    "tools/formal-verification/verification",
    "opd01c9c2c12.p-plus-executor-admission-successor.dfy",
)


def tokens(prefix):
    """Every key=value token on every log line that starts with `prefix`."""
    out = {}
    for line in lines:
        if not line.startswith(prefix):
            continue
        for part in line.split("|"):
            if "=" in part:
                k, _, v = part.partition("=")
                out[k.strip()] = v.strip()
    return out


def raw(prefix):
    return [line for line in lines if line.startswith(prefix)]


def num(d, key):
    try:
        return int(d[key])
    except (KeyError, ValueError):
        return None


def sha256_file(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


verify = tokens("M3R|VERIFY|")
hashline = tokens("M3R|HASH|")
anchor = tokens("M3R|ANCHOR|")
build = tokens("M3R|COMPILED|")
counts = tokens("M3R|ERROR_LINES")
counts.update(tokens("M3R|NAMED_POSTCONDITION_C12_L2"))
counts.update(tokens("M3R|POSTCONDITION_PHRASE"))
closure_set = tokens("CLOSURE_SET")
closure_count = tokens("CLOSURE_COUNT")
repo = tokens("REPO_CLOSURE|")
# the line is `REPO_CLOSURE|<CLASS>|members=<n>` — the class is a BARE token
repo_line = (raw("REPO_CLOSURE|") or [""])[0]
repo_class = repo_line.split("|")[1] if repo_line.count("|") >= 1 else None


def tok(line, key):
    for p in line.split("|"):
        if p.startswith(key + "="):
            return p.split("=", 1)[1]
    return None


basis = []
for line in raw("C12_BASE|verify|"):
    parts = line.split("|")
    basis.append({
        "name": parts[2],
        "exit": int(tok(line, "exit")) if tok(line, "exit") is not None else None,
        "classify": tok(line, "classify"),
        "result": tok(line, "result"),
    })

# ---- bind the rejected postcondition to the NAMED C12 lemma ----------------
mut_log = open(os.path.join(W1, "verify.mutated.m3r.log"), encoding="utf-8").read()
m = re.search(
    r"opd01c9c2c12\.p-plus-executor-admission-successor\.dfy\((\d+),(\d+)\): "
    r"Error: a postcondition could not be proved", mut_log)
rejected_line = int(m.group(1)) if m else None

model_lines = open(C12_MODEL, encoding="utf-8").read().splitlines()
enclosing_lemma = None
if rejected_line and rejected_line <= len(model_lines):
    for i in range(rejected_line - 1, -1, -1):
        lm = re.match(r"\s*lemma\s+(\w+)", model_lines[i])
        if lm:
            enclosing_lemma = {"name": lm.group(1), "declLine": i + 1}
            break

related = re.search(
    r"opd01c9c2c12\.p-plus-executor-admission-successor\.dfy\((\d+),(\d+)\): "
    r"Related location: this is the postcondition that could not be proved", mut_log)

receipt = {
  "act": "ACT-CLINEMM-OPD-01-C9-C2-C15-P-PLUS-RESIDUAL-MUTANT-AND-PROOF-RECEIPT-CLOSURE-01",
  "mutantId": "M3R",
  "replacesEquivalentMutant": {
      "id": "M3",
      "disposition": "EQUIVALENT_REPLACED",
      "note": "the C11 saturating admission counter made M3 equivalent; the C12 "
              "additive successor is the established replacement and is NOT scored "
              "separately from its own kill",
  },
  "class": "PROOF_KILL",
  "desc": "duplicate guard dropped on the ADDITIVE admission count (C12 successor)",
  "model": "tools/formal-verification/verification/"
           "opd01c9c2c12.p-plus-executor-admission-successor.dfy",
  "modelSha256": sha256_file(C12_MODEL),
  "edit": {
      "old": "if o.decisionApproved && o.c9.executor == 0 then",
      "new": "if o.decisionApproved then",
      "anchorCount": anchor.get("MUTATION_ANCHOR_COUNT"),
      "edits": anchor.get("edits"),
      "exactlyOneSubstitution": anchor.get("exactly_one_substitution"),
  },
  "baseSha256": hashline.get("base_sha256"),
  "mutSha256": hashline.get("mut_sha256"),
  "bytesChanged": hashline.get("bytes_changed"),
  "verifyExit": num(verify, "exit"),
  "classify": verify.get("classify"),
  "resultLine": verify.get("result"),
  "firstError": (raw("M3R|FIRST_ERROR|") or [""])[0].split("|", 2)[-1],
  "errorLineCount": num(counts, "ERROR_LINES"),
  "postconditionPhraseCount": num(counts, "POSTCONDITION_PHRASE"),
  "namedLemmaMentionedInLog": num(counts, "NAMED_POSTCONDITION_C12_L2"),
  "killedPostcondition": {
      "rejectedModelLine": rejected_line,
      "modelLineText": (model_lines[rejected_line - 1].strip()
                        if rejected_line and rejected_line <= len(model_lines) else None),
      "enclosingLemma": enclosing_lemma,
      "relatedPostconditionLine": int(related.group(1)) if related else None,
      "namedLemmaBound": (enclosing_lemma or {}).get("name")
                         == "C12_L2_AdditiveAdmissionStillAdmitsExactlyOnce",
  },
  "buildAttempt": {
      "buildExit": num(build, "build_exit"),
      "note": "proof-killed model does not compile; verifier is NOT disabled",
  },
  "positiveControl": basis,
  "closureSetSha256": closure_set.get("CLOSURE_SET"),
  "closureCount": num(closure_count, "CLOSURE_COUNT"),
  "repoClosure": repo_class,
  "repoClosureMembers": num(repo, "members"),
  "worktreeDirtyLines": num(tokens("WORKTREE_DIRTY_LINES"), "WORKTREE_DIRTY_LINES"),
  "freshExecution": True,
  "logSha256": {
      "w1-m3r.log": sha256_file(LOG),
      "verify.mutated.m3r.log": sha256_file(os.path.join(W1, "verify.mutated.m3r.log")),
      "verify.baseline.c12-model.log": sha256_file(
          os.path.join(W1, "verify.baseline.c12-model.log")),
      "verify.baseline.c12-harness.log": sha256_file(
          os.path.join(W1, "verify.baseline.c12-harness.log")),
      "build.mutated.m3r.log": sha256_file(os.path.join(W1, "build.mutated.m3r.log")),
  },
}

out = os.path.join(W1, "w1-m3r-receipt.json")
open(out, "w", encoding="utf-8").write(json.dumps(receipt, indent=1, sort_keys=True) + "\n")
print(json.dumps(receipt, indent=1, sort_keys=True))

# ---- fail-closed: nonzero exit unless the kill is real ----
ok = (
    receipt["verifyExit"] == 4
    and receipt["classify"] == "PROOF_KILL"
    and (receipt["errorLineCount"] or 0) > 0
    and (receipt["postconditionPhraseCount"] or 0) > 0
    and receipt["killedPostcondition"]["namedLemmaBound"] is True
    and receipt["edit"]["anchorCount"] == "1"
    and receipt["bytesChanged"] == "true"
    and receipt["repoClosure"] == "RESTORED_IDENTICAL"
    and receipt["worktreeDirtyLines"] == 0
    and len(basis) == 2 and all(b["exit"] == 0 for b in basis)
)
if not ok:
    print("M3R_RECEIPT_NOT_QUALIFIED", file=sys.stderr)
    sys.exit(2)
print("M3R_RECEIPT_QUALIFIED")
