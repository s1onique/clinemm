#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C15 — the OMITTED inherited admission controls.

C14's 23-control batch (A00, A01, A02, A02b, A03, A03b, A04, A04b, A04c, A06,
A06b, A07, A07b, A08, A08b, A09, A09b, A10, A10b, A10c, A10d, A11) omitted two
explicit prior subvariants:

  A02c  duplicate source/participant or IDENTITY key in the SERIALIZED
        receipt/context (the consumed offline provenance);
  A11b  actual path escape / symlink to a file OUTSIDE the owned scratch /
        admitted root, with valid-SHAPED artefact metadata.

Each control starts from the FRESH C15 baseline (a real committed qualifying
run), applies ONE witnessed mutation, and must observe:
  * the intended input actually changed,
  * a NAMED refusal through the REAL authority / dispatcher path,
  * ZERO comparator dispatches.

usage: controls-c15-residual.py <out-dir>
"""
import hashlib
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
for p in (HERE, os.path.join(
        HERE, "..", "..",
        "ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-"
        "QUALIFICATION-CLOSURE-01", "evidence")):
    p = os.path.abspath(p)
    if p not in sys.path:
        sys.path.insert(0, p)
import c14_admission as A  # noqa: E402  frozen predecessor
import c15_admission as C  # noqa: E402  versioned serialized-seam fix

BASE = os.path.join(HERE, "fresh-baseline")
ARTEFACT_KEYS = A.ARTEFACT_KEYS


def load(p):
    with open(p, encoding="utf-8") as fh:
        return json.load(fh)


class Ctx:
    def __init__(self):
        self.root = A.repo_root()
        self.head = A.git(self.root, "rev-parse", "HEAD").strip()
        self.tree = A.git(self.root, "rev-parse", "HEAD^{tree}").strip()
        self.rep = load(os.path.join(BASE, "run-report.json"))
        self.receipt = load(os.path.join(BASE, "receipt.json"))
        self.ctxdoc = load(os.path.join(BASE, "invocation-context.json"))
        self.scratch = self.rep["scratchRoot"]

    def mint(self):
        r = self.rep
        return A.mint_invocation(
            invocation_id=r["invocationId"], scratch_root=self.scratch,
            scratch_token_path=os.path.join(self.scratch, ".c14-owner-token"),
            subject_head=self.head, subject_tree=self.tree,
            staged=dict(self.receipt["staged"]),
            steps=[dict(s) for s in r["steps"]],
            artefacts={k: dict(v) for k, v in r["artefacts"].items()},
            comparator_argv=list(r["comparatorArgv"]), kind=r["kind"],
            root=self.root, cache=os.path.join(self.scratch, "nix-cache"))


def main():
    out_dir = sys.argv[1]
    os.makedirs(out_dir, exist_ok=True)
    c = Ctx()
    results = []
    dispatcher = A.Dispatcher()
    tmp = tempfile.mkdtemp(prefix="c15ctl-", dir="/tmp")
    ex0 = os.path.join(BASE, "expected.raw")
    ob0 = os.path.join(BASE, "observed.log")

    def record(case, **kw):
        kw.setdefault("comparatorDispatches", dispatcher.count)
        kw["case"] = case
        kw["result"] = "PASS" if kw.pop("ok") else "FAIL"
        results.append(kw)
        print("%s|%s" % (case, kw["result"]))

    # ---- A00 positive control: the fresh C15 live baseline is ADMITTED ------
    inv0 = c.mint()
    ok0, reasons0, _ = A.admit(inv0, ex0, ob0)
    record("A00-c15-positive-live-baseline", ok=ok0, admitted=ok0,
           reason_count=len(reasons0), reasons_excerpt=reasons0[:3])

    # ---- A02c: DUPLICATE identity key in the SERIALIZED context ------------
    ctx_text = json.dumps(c.ctxdoc, indent=1, sort_keys=True)
    needle = '"invocationId": "%s",' % c.ctxdoc["invocationId"]
    assert ctx_text.count(needle) == 1, "duplicate-key anchor is not unique"
    dup_val = "c15-dup-identity-conflicting-value"

    dup_ctx = os.path.join(tmp, "a02c-dup-context.json")
    open(dup_ctx, "w", encoding="utf-8").write(
        ctx_text.replace(needle, needle + '\n "invocationId": "%s",' % dup_val, 1))
    dup_rc = dict(c.receipt)
    dup_rc["invocationContextSha256"] = hashlib.sha256(
        open(dup_ctx, "rb").read()).hexdigest()
    dup_receipt = os.path.join(tmp, "a02c-dup-receipt.json")
    open(dup_receipt, "w", encoding="utf-8").write(
        json.dumps(dup_rc, indent=1, sort_keys=True) + "\n")

    frozen = A.offline_verify(dup_receipt, dup_ctx, ex0, ob0)
    strict = C.strict_offline_verify(dup_receipt, dup_ctx, ex0, ob0)
    named = [r for r in strict["refusalReasons"] if "DUPLICATE_JSON_KEYS" in r]
    deser = json.load(open(dup_receipt, encoding="utf-8"))
    ok_d, reasons_d, _ = A.admit(deser, ex0, ob0)
    record("A02c-duplicate-identity-key-serialized-context",
           ok=(strict["duplicateKeysRejected"] and bool(named)
               and strict["qualifying"] is False
               and strict["comparatorDispatches"] == 0
               and frozen["qualifying"] is False
               and frozen["comparatorDispatches"] == 0
               and (not ok_d)
               and any("NO LIVE TRUSTED INVOCATION" in r for r in reasons_d)),
           admitted=strict["qualifying"],
           duplicateKeysRejected=strict["duplicateKeysRejected"],
           strict_refusal_named=named[:1],
           frozen_classification=frozen["classification"],
           frozen_qualifying=frozen["qualifying"],
           deserialized_admit_reasons=reasons_d[:1])

    # ---- A02c-b: duplicate key with an IDENTICAL value (strongest form) ----
    same_ctx = os.path.join(tmp, "a02c-b-same-context.json")
    open(same_ctx, "w", encoding="utf-8").write(
        ctx_text.replace(needle, needle + "\n " + needle, 1))
    same_rc = dict(c.receipt)
    same_rc["invocationContextSha256"] = hashlib.sha256(
        open(same_ctx, "rb").read()).hexdigest()
    same_receipt = os.path.join(tmp, "a02c-b-same-receipt.json")
    open(same_receipt, "w", encoding="utf-8").write(
        json.dumps(same_rc, indent=1, sort_keys=True) + "\n")
    frozen_same = A.offline_verify(same_receipt, same_ctx, ex0, ob0)
    strict_same = C.strict_offline_verify(same_receipt, same_ctx, ex0, ob0)
    record("A02c-b-duplicate-key-same-value",
           ok=(strict_same["duplicateKeysRejected"]
               and strict_same["qualifying"] is False
               and strict_same["comparatorDispatches"] == 0
               and frozen_same["qualifying"] is False
               and frozen_same["documents"].get("invocationIdsAgree") is True),
           admitted=strict_same["qualifying"],
           duplicateKeysRejected=strict_same["duplicateKeysRejected"],
           frozen_invocationIdsAgree=frozen_same["documents"].get(
               "invocationIdsAgree"),
           strict_refusal_named=[r for r in strict_same["refusalReasons"]
                                 if "DUPLICATE_JSON_KEYS" in r][:1])

    # ---- A11b-1: real path ESCAPE outside the admitted root ----------------
    inv = c.mint()
    exe = inv.artefacts["expected"]["executablePath"]
    esc_dir = os.path.join(tmp, "escaped")
    os.makedirs(esc_dir, exist_ok=True)
    esc = os.path.join(esc_dir, os.path.basename(exe))
    shutil.copy2(exe, esc)
    esc_real = os.path.realpath(esc)
    outside = not A._inside(esc_real, inv.scratch_real)
    inv.artefacts["expected"].update({
        "executablePath": esc,
        "executableName": os.path.basename(esc),
        "executableSha256": A.sha256_file(esc),
        "executableSizeBytes": os.path.getsize(esc),
    })
    shaped = set(inv.artefacts["expected"].keys()) == ARTEFACT_KEYS
    ok, reasons, _ = A.admit(inv, ex0, ob0)
    hit = any("escapes the admitted root" in r for r in reasons)
    record("A11b-path-escape-outside-admitted-root",
           ok=(outside and shaped and (not ok) and hit
               and dispatcher.count == 0),
           admitted=ok, realpath_escapes_admitted_root=outside,
           valid_shaped_metadata=shaped, named_refusal_present=hit,
           reasons_excerpt=reasons[:3])

    # ---- A11b-2: SYMLINK inside the allowed root pointing OUTSIDE ----------
    inv2 = c.mint()
    link = os.path.join(inv2.scratch_root, "c15-symlink-exec.js")
    if os.path.lexists(link):
        os.remove(link)
    os.symlink(esc, link)
    is_link = os.path.islink(link)
    link_real = os.path.realpath(link)
    link_outside = not A._inside(link_real, inv2.scratch_real)
    inv2.artefacts["expected"].update({
        "executablePath": link,
        "executableName": os.path.basename(link),
        "executableSha256": A.sha256_file(link),
        "executableSizeBytes": os.path.getsize(link),
    })
    ok2, reasons2, _ = A.admit(inv2, ex0, ob0)
    hit2 = any("is a symlink" in r for r in reasons2)
    record("A11b-symlink-executable-to-outside-file",
           ok=(is_link and link_outside and (not ok2) and hit2
               and dispatcher.count == 0),
           admitted=ok2, is_symlink=is_link,
           symlink_realpath_outside_root=link_outside,
           named_refusal_present=hit2, reasons_excerpt=reasons2[:3])
    if os.path.lexists(link):
        os.remove(link)

    passed = sum(1 for r in results if r["result"] == "PASS")
    out = os.path.join(out_dir, "c15-residual-controls.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump({"act": "ACT-CLINEMM-OPD-01-C9-C2-C15-P-PLUS-RESIDUAL-MUTANT-"
                          "AND-PROOF-RECEIPT-CLOSURE-01",
                   "subjectHead": c.head, "subjectTree": c.tree,
                   "baselineInvocationId": c.rep["invocationId"],
                   "results": results, "passed": passed, "total": len(results),
                   "comparatorDispatches": dispatcher.count},
                  fh, indent=1, sort_keys=True)
        fh.write("\n")
    print("C15_RESIDUAL_CONTROLS=%d/%d comparator_dispatches=%d"
          % (passed, len(results), dispatcher.count))
    shutil.rmtree(tmp, ignore_errors=True)
    return 0 if passed == len(results) and dispatcher.count == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
