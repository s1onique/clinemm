#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C2 -- W2 SEMANTIC MUTATION CAMPAIGN (R5/R7).

Each mutant is ONE SITE semantic change applied to an ISOLATED TEMP COPY of a
frozen verified model. KILLED = `dafny verify` fails with a VERIFICATION error
at the mapped intended lemma (never a parse/type error, timeout or crash).
The frozen originals are never modified: baseline verify+audit are re-run at
the end and the SHA-256 of every frozen byte is compared with the start value.
"""
import glob
import hashlib
import os
import re
import shutil
import subprocess
import sys
import tempfile

SRC = (
    "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/"
    "tools/formal-verification/verification"
)
RECEIPT = sys.argv[1] if len(sys.argv) > 1 else None
LINES = []


def emit(s):
    LINES.append(s)
    print(s)


def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


def run(args, cwd):
    p = subprocess.run(args, cwd=cwd, capture_output=True, text=True)
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def one_line(s, n=140):
    return re.sub(r"\s+", " ", s).strip()[:n]


MODELS = [
    "aa02c3c4.residual-opaque-authority.dfy",
    "aa0532c4c3.w02-receiving-projection.dfy",
    "aa0531c1.generic-prerequisite-verification-composition.dfy",
    "aa0524.context-bound-toolchain-readiness.dfy",
    "aa0515c1.corpus-delivery-accounting.dfy",
    "aa0532c3c2.actual-execution-context-composition.dfy",
    "aa0526c1.generic-execution-and-structured-results.dfy",
]
HARNESSES = [
    "aa02c3c4.correspondence-harness.dfy",
    "aa0532c4c3.correspondence-harness.dfy",
    "aa0531c1.correspondence-harness.dfy",
    "aa0524.correspondence-harness.dfy",
    "aa0515c1.correspondence-harness.dfy",
    "aa0532c3c2.correspondence-harness.dfy",
    "aa0526c1.generic-execution-and-structured-results.oracle.dfy",
]

rc, out = run(["dafny", "--version"], SRC)
emit("AA0533C2_MUT|tool|dafny=%s" % one_line(out, 40))

start = {}
for m in MODELS + HARNESSES:
    start[m] = sha(os.path.join(SRC, m))
    emit("AA0533C2_MUT|FROZEN_SHA|%s|%s" % (m, start[m]))

for m in MODELS + HARNESSES:
    rc, out = run(["dafny", "verify", m], SRC)
    emit("AA0533C2_MUT|BASELINE_VERIFY|%s|exit=%d|%s" % (m, rc, one_line(out)))
    rc2, out2 = run(["dafny", "audit", m], SRC)
    emit("AA0533C2_MUT|BASELINE_AUDIT|%s|exit=%d|%s" % (m, rc2, one_line(out2)))


def lemma_at(line, path):
    name = None
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        for i, text in enumerate(f, start=1):
            if i > line:
                break
            mt = re.match(r"\s*lemma\s+([A-Za-z0-9_]+)", text)
            if mt:
                name = mt.group(1)
    return name


# (key, family, verified model, mutated file, exact old text, exact new text,
#  intended failing lemma, semantic description)
CASES = [
    (
        "M01", "F1", "aa02c3c4.residual-opaque-authority.dfy",
        "aa02c3c4.residual-opaque-authority.dfy",
        "  case NotSingleAndChain => !hasR0PathBearingLeaf",
        "  case NotSingleAndChain => true",
        "B3_CwdCompositionIneligibleRefuses",
        "ineligible cd-composition with an R0 path-bearing leaf becomes eligible",
    ),
    (
        "M02", "F3", "aa0524.context-bound-toolchain-readiness.dfy",
        "aa0524.context-bound-toolchain-readiness.dfy",
        "  if obs.source != CbTrustedHost then CbUnknown",
        "  if false then CbUnknown",
        "R4_UntrustedSourceNeverEstablishesReadiness",
        "untrusted candidate/lookup source alone establishes trusted readiness",
    ),
    (
        "M03", "F3", "aa0532c3c2.actual-execution-context-composition.dfy",
        "aa0532c3c2.actual-execution-context-composition.dfy",
        "  else if obs.revision != ctx.revision then R_Unknown",
        "  else if false then R_Unknown",
        "F4_RevisionChangeRefuses",
        "configuration revision binding is ignored",
    ),
    (
        "M04", "F4", "aa0532c3c2.actual-execution-context-composition.dfy",
        "aa0532c3c2.actual-execution-context-composition.dfy",
        "  else if !obs.granted then R_Unknown",
        "  else if false then R_Unknown",
        "F4_RevokedGrantRefuses",
        "revoked authority / invalidated observation is still accepted",
    ),
    (
        "M05", "F2", "aa0532c4c3.w02-receiving-projection.dfy",
        "aa0532c4c3.w02-receiving-projection.dfy",
        "    if MayDispatch(request, resp, alreadyConsumed) then",
        "    if true then",
        "R1_PendingHasNoAttempt",
        "admission predicate ignored: pending/denied/foreign/consumed dispatches",
    ),
    (
        "M06", "F2", "aa0532c4c3.w02-receiving-projection.dfy",
        "aa0532c4c3.w02-receiving-projection.dfy",
        "      if prepareSucceeds then Effect(1, 1) else Effect(1, 0)",
        "      if prepareSucceeds then Effect(1, 1) else Effect(1, 1)",
        "R2_MatchedApprovalBlockedPrepareAttemptsWithoutStart",
        "blocked prepare conflates attempt with start",
    ),
    (
        "M07", "F4", "aa0532c3c2.actual-execution-context-composition.dfy",
        "aa0532c3c2.actual-execution-context-composition.dfy",
        "function SameMaterial(a: EnvMaterial, b: EnvMaterial): bool {\n  a == b\n}",
        "function SameMaterial(a: EnvMaterial, b: EnvMaterial): bool {\n  a.route == b.route\n}",
        "F2_CaptureWithoutObservableRouteIsWithheld",
        "effective execution context/target material ignored (route-only equality)",
    ),
    (
        "M08", "F4", "aa0526c1.generic-execution-and-structured-results.dfy",
        "aa0526.cq-dogfood-workload.dfy",
        "  so.producerExitObserved && so.producerExit == 0 && ProcessSucceeded(o.terminal)",
        "  so.displayedExit == 0",
        "G2_WrapperDisplayedZeroIsNotProducerSuccess",
        "wrapper display success conceals the nonzero/unobserved producer exit",
    ),
    (
        "M09", "F4", "aa0526c1.generic-execution-and-structured-results.dfy",
        "aa0526c1.generic-execution-and-structured-results.dfy",
        "  fullyVisited &&\n  DistinctSeq(expected) &&",
        "  DistinctSeq(expected) &&",
        "G3_PartialScanCannotClaimExact",
        "a partial (truncated) scan claims exact completeness",
    ),
]

total = 0
kills = 0
for key, fam, model, mutfile, old, new, want, desc in CASES:
    total += 1
    work = tempfile.mkdtemp(prefix="aa0533c2-%s-" % key)
    for f in glob.glob(os.path.join(SRC, "*.dfy")):
        shutil.copy2(f, work)
    tp = os.path.join(work, mutfile)
    with open(tp, "r", encoding="utf-8") as fh:
        txt = fh.read()
    n = txt.count(old)
    if n != 1:
        emit(
            "AA0533C2_MUT|%s|family=%s|model=%s|mutation=%s|status=SITE_NOT_UNIQUE(count=%d)|killed=NO|expected=%s"
            % (key, fam, model, desc, n, want)
        )
        shutil.rmtree(work)
        continue
    with open(tp, "w", encoding="utf-8") as fh:
        fh.write(txt.replace(old, new, 1))
    rc, out = run(["dafny", "verify", model], work)
    lemmas = []
    kind = "SURVIVED"
    if rc != 0:
        if "resolution" in out or "parse" in out or "syntax" in out:
            kind = "PARSE_OR_TYPE"
        else:
            kind = "VERIFICATION"
            for mt in re.finditer(re.escape(model) + r"\((\d+),\d+\): Error", out):
                nm = lemma_at(int(mt.group(1)), os.path.join(work, model))
                if nm and nm not in lemmas:
                    lemmas.append(nm)
    killed = "YES" if (kind == "VERIFICATION" and want in lemmas) else "NO"
    if killed == "YES":
        kills += 1
    emit(
        "AA0533C2_MUT|%s|family=%s|model=%s|target=%s|mutation=%s|exit=%d|kind=%s|killed=%s|expected=%s|lemmas=%s"
        % (key, fam, model, mutfile, desc, rc, kind, killed, want, ",".join(lemmas))
    )
    shutil.rmtree(work)

emit("AA0533C2_MUT|SUMMARY|cases=%d|killed=%d" % (total, kills))

changed = []
for m in MODELS + HARNESSES:
    if sha(os.path.join(SRC, m)) != start[m]:
        changed.append(m)
emit(
    "AA0533C2_MUT|RESTORE|frozenBytesUnchanged=%s|changed=%s"
    % ("YES" if not changed else "NO", ",".join(changed) or "none")
)

for m in MODELS:
    rc, out = run(["dafny", "verify", m], SRC)
    emit("AA0533C2_MUT|RESTORE_VERIFY|%s|exit=%d|%s" % (m, rc, one_line(out, 60)))
    rc2, out2 = run(["dafny", "audit", m], SRC)
    emit("AA0533C2_MUT|RESTORE_AUDIT|%s|exit=%d|%s" % (m, rc2, one_line(out2, 60)))

if RECEIPT:
    with open(RECEIPT, "w", encoding="utf-8") as fh:
        fh.write("\n".join(LINES) + "\n")

