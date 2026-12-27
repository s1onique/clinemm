#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C14 — A01..A12 admission + seal controls.

Each control starts from the FRESH C14 baseline (a real committed run) by
minting a LIVE TrustedInvocation in-process, applies ONE real mutation, and then
runs the C14 admission gate. Invariant for every control:

  * the intended input actually changed,
  * admission REFUSES with the named reason,
  * the comparator is dispatched ZERO times.

usage: controls-c14-full.py <out-dir>
"""
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import c14_admission as A  # noqa: E402
import c14_seal as S  # noqa: E402

BASE = os.path.join(HERE, "w1b-baseline")


def load(p):
    with open(p, encoding="utf-8") as fh:
        return json.load(fh)


def dump(p, obj):
    with open(p, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, indent=1, sort_keys=True)
        fh.write("\n")


class Ctx:
    def __init__(self):
        self.root = A.repo_root()
        self.head = A.git(self.root, "rev-parse", "HEAD").strip()
        self.tree = A.git(self.root, "rev-parse", "HEAD^{tree}").strip()
        self.rep = load(os.path.join(BASE, "run-report.json"))
        self.receipt = load(os.path.join(BASE, "receipt.json"))
        self.scratch = self.rep["scratchRoot"]

    def mint(self):
        r = self.rep
        inv = A.mint_invocation(
            invocation_id=r["invocationId"], scratch_root=self.scratch,
            scratch_token_path=os.path.join(self.scratch, ".c14-owner-token"),
            subject_head=self.head, subject_tree=self.tree,
            staged=dict(self.receipt["staged"]),
            steps=[dict(s) for s in r["steps"]],
            artefacts={k: dict(v) for k, v in r["artefacts"].items()},
            comparator_argv=list(r["comparatorArgv"]), kind=r["kind"],
            root=self.root, cache=os.path.join(self.scratch, "nix-cache"))
        return inv


def main():
    out_dir = sys.argv[1]
    os.makedirs(out_dir, exist_ok=True)
    ctx = Ctx()
    ex0 = os.path.join(BASE, "expected.raw")
    ob0 = os.path.join(BASE, "observed.log")
    results = []
    dispatcher = A.Dispatcher()
    tmp = tempfile.mkdtemp(prefix="c14ctl-", dir="/tmp")
    cleanup = []

    def run(name, expect, mutate):
        inv = ctx.mint()
        ex, ob = ex0, ob0
        cleanup.clear()
        try:
            res = mutate(inv, ex, ob)
            if isinstance(res, tuple):
                ex, ob = res
            ok, reasons, _info = A.admit(inv, ex, ob)
            hit = any(expect in r for r in reasons)
            if ok:
                dispatcher.dispatch(inv, ex, ob, [])
            rec = {
                "case": name, "expected_reason": expect,
                "admitted": ok, "named_refusal_present": hit,
                "reason_count": len(reasons), "reasons_excerpt": reasons[:3],
                "comparatorDispatches": dispatcher.count,
                "result": "PASS" if (not ok and hit and dispatcher.count == 0) else "FAIL",
            }
        finally:
            for c in cleanup:
                c()
        results.append(rec)
        print("%s|%s|hit=%s|dispatches=%d" % (name, rec["result"], rec["named_refusal_present"],
                                              rec["comparatorDispatches"]))
        return rec

    # ---- positive control: the unmutated live baseline is ADMITTED -----------
    inv0 = ctx.mint()
    ok0, reasons0, _ = A.admit(inv0, ex0, ob0)
    results.append({"case": "A00-positive-live-baseline", "admitted": ok0,
                    "reason_count": len(reasons0), "reasons_excerpt": reasons0[:3],
                    "comparatorDispatches": dispatcher.count,
                    "result": "PASS" if ok0 else "FAIL"})
    print("A00-positive-live-baseline|%s" % ("PASS" if ok0 else "FAIL"))

    # ---- A01..A11: real mutations of the live invocation / actual disk state --
    def m_a01(inv, ex, ob):
        inv.staged = {}
    run("A01-empty-participant-roster", "EMPTY", m_a01)

    def m_a02(inv, ex, ob):
        inv.staged.pop(sorted(inv.staged)[0])
    run("A02-missing-closure-member", "MISSING required member", m_a02)

    def m_a02b(inv, ex, ob):
        inv.staged["extra-injected.dfy"] = {"sha256": "0" * 64, "sizeBytes": 1}
    run("A02b-extra-closure-member", "UNEXPECTED extra member", m_a02b)

    def m_a03(inv, ex, ob):
        inv.staged.pop("opd01c9c2c9.registered-bound-start-successor.harness.dfy", None)
    run("A03-c9-harness-dropped-from-roster", "MISSING required member", m_a03)

    def m_a03b(inv, ex, ob):
        p = os.path.join(ctx.scratch, "src",
                         "opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy")
        orig = open(p, "rb").read()
        with open(p, "ab") as fh:
            fh.write(b"\n// c14 A03b real staged mutation\n")
        cleanup.append(lambda: open(p, "wb").write(orig))
    run("A03b-real-staged-file-mutated", "bytes CHANGED", m_a03b)

    def m_a04(inv, ex, ob):
        inv.subject_head = "0" * 40
    run("A04-wrong-subject-head", "subject changed", m_a04)

    def m_a04b(inv, ex, ob):
        inv.subject_tree = "1" * 40
    run("A04b-wrong-subject-tree", "subject changed", m_a04b)

    def m_a04c(inv, ex, ob):
        marker = os.path.join(ctx.root,
                              "docs/acts", A.ACT_ID, "evidence", "._c14_dirty_marker")
        open(marker, "w").write("dirty\n")
        cleanup.append(lambda: os.path.isfile(marker) and os.remove(marker))
    run("A04c-dirty-worktree", "worktree is DIRTY", m_a04c)

    run("A06-swapped-raw-pair", "observed raw bytes are not the invocation artefact",
        lambda inv, ex, ob: (ex, ex))

    alt = "/tmp/c14-run-pb/observed.log"
    if os.path.isfile(alt):
        run("A06b-cross-pair-distinct-run", "observed raw bytes are not the invocation artefact",
            lambda inv, ex, ob: (ex, alt))

    def m_a07(inv, ex, ob):
        src = inv.artefacts["expected"]["executablePath"]
        # keep the substitute INSIDE the runner-owned scratch so the escaping-root
        # check is NOT the discriminator: the actual byte identity must fail.
        dst = os.path.join(ctx.scratch, "base", "c12p-substituted.js")
        shutil.copy2(src, dst)
        with open(dst, "ab") as fh:
            fh.write(b"\n// substituted after build\n")
        inv.artefacts["expected"]["executablePath"] = dst
    run("A07-executable-changed-after-build", "ACTUAL executable", m_a07)

    def m_a07b(inv, ex, ob):
        inv.artefacts["expected"]["executablePath"] = os.path.join(
            ctx.root, "sdk/packages/core/dist/extensions/config/runtime-commands.d.ts")
    run("A07b-declaration-not-executable", "not a real compiled .js artifact", m_a07b)

    def m_a08(inv, ex, ob):
        # a REAL .js artifact that is NOT the compiled @cline/core dist entry
        inv.artefacts["observed"]["executablePath"] = os.path.join(
            ctx.scratch, "base", "c11p.js")
    run("A08-wrong-sdk-module-identity", "escapes the admitted root", m_a08)

    def m_a08b(inv, ex, ob):
        d = os.path.join(ctx.root,
                         "sdk/packages/core/dist/extensions/config/runtime-commands.d.ts")
        inv.artefacts["observed"]["executablePath"] = d
        inv.artefacts["observed"]["executableName"] = os.path.basename(d)
        inv.artefacts["observed"]["executableSha256"] = A.sha256_file(d)
        inv.artefacts["observed"]["executableSizeBytes"] = os.path.getsize(d)
    run("A08b-declaration-as-observed-executable", "not a real compiled .js artifact", m_a08b)

    def m_a09(inv, ex, ob):
        dst = os.path.join(tmp, "tampered-expected.raw")
        shutil.copy2(ex, dst)
        with open(dst, "ab") as fh:
            fh.write(b"\nTAMPERED\n")
        return dst, ob
    run("A09-raw-tampered-on-disk", "raw bytes are not the invocation artefact", m_a09)

    def m_a09b(inv, ex, ob):
        # a genuinely DIFFERENT real raw (the witness log) submitted as the
        # expected oracle projection; the C12/C11 projections are byte-identical
        # so expected.c11.raw would be a no-op substitution.
        dst = os.path.join(tmp, "foreign-expected.raw")
        shutil.copy2(ob, dst)
        return dst, ob
    run("A09b-raw-substituted-other-artefact", "expected raw bytes are not the invocation artefact",
        m_a09b)

    def m_a10(inv, ex, ob):
        inv.steps[0]["exit"] = 1
    run("A10-nonzero-process-exit", "exited 1", m_a10)

    def m_a10b(inv, ex, ob):
        inv.steps = inv.steps[:-1]
    run("A10b-missing-required-step", "step roster mismatch", m_a10b)

    def m_a10c(inv, ex, ob):
        inv.steps = list(inv.steps) + [dict(inv.steps[-1])]
    run("A10c-duplicate-step", "step roster mismatch", m_a10c)

    def m_a10d(inv, ex, ob):
        inv.steps = [inv.steps[1], inv.steps[0]] + list(inv.steps[2:])
    run("A10d-wrong-step-order", "step roster mismatch", m_a10d)

    def m_a11(inv, ex, ob):
        inv.artefacts["expected"]["unknownField"] = "x"
    run("A11-malformed-artefact-entry", "malformed", m_a11)

    # ---- A12: seal refuses a GREEN verdict not bound to this exact raw pair ---
    seal_dir = os.path.join(tmp, "a12-seal")
    shutil.copytree(BASE, seal_dir)
    shutil.copy2(os.path.join(BASE, "expected.c11.raw"),
                 os.path.join(seal_dir, "expected.raw"))
    ok_seal, seal_reasons, _ = S.seal_check(seal_dir)
    wok, _wr, _ = S.write_manifest(seal_dir, ["receipt.json", "expected.raw",
                                             "observed.log", "verdict.log"])
    manifest_created = os.path.isfile(os.path.join(seal_dir, "SEAL_MANIFEST.txt"))
    results.append({
        "case": "A12-seal-refuses-mismatched-GREEN-pair",
        "seal_accepted": ok_seal,
        "named_failure_present": any("raw bytes on disk != recorded" in r for r in seal_reasons),
        "seal_reasons": seal_reasons[:3],
        "manifest_created_on_refusal": manifest_created,
        "comparatorDispatches": dispatcher.count,
        "result": "PASS" if (not ok_seal and not wok and not manifest_created
                             and dispatcher.count == 0) else "FAIL",
    })
    print("A12-seal-refuses-mismatched-GREEN-pair|%s" % results[-1]["result"])

    passed = sum(1 for r in results if r["result"] == "PASS")
    out = os.path.join(out_dir, "c14-admission-controls.json")
    dump(out, {"subjectHead": ctx.head, "subjectTree": ctx.tree,
               "baselineInvocationId": ctx.rep["invocationId"],
               "results": results, "passed": passed, "total": len(results),
               "comparatorDispatches": dispatcher.count})
    print("C14_CONTROLS=%d/%d comparator_dispatches=%d"
          % (passed, len(results), dispatcher.count))
    print("CONTROLS_REPORT=%s" % out)
    shutil.rmtree(tmp, ignore_errors=True)
    return 0 if passed == len(results) and dispatcher.count == 0 else 1


if __name__ == "__main__":
    sys.exit(main())