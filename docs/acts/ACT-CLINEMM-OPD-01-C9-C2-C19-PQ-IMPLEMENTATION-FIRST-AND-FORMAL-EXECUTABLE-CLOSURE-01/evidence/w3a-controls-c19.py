#!/usr/bin/env python3
"""ACT-C19 W3a — REFUSAL CONTROLS at the REAL C19 admission/Dispatcher boundary.

Every control builds a LIVE in-process trusted invocation (same C14 token) and
mutates ONE thing, then asserts:
  * the named refusal reason is present, and
  * the REAL C14 Dispatcher was invoked ZERO times (no comparator dispatch on a
    refused subject, and no row consumption as a consequence).

One control (D1) requires a deliberately dirty worktree and restores it.
Results are written OUTSIDE the repo so the admitted subject stays clean.
"""
import json
import os
import shutil
import sys
import tempfile
import uuid

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import c19_admission as M  # noqa: E402

A = M.A
REPO = M.ROOT
BASE = os.path.join(HERE, "w3a-positive-baseline")
CTX = os.path.join(BASE, "c19-positive-baseline-context.json")
REC = os.path.join(BASE, "c19-positive-baseline-receipt.json")
SUM = os.path.join(BASE, "c19-positive-baseline-summary.json")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), "c19-w3a-controls-out")
KIND = "c19-positive-baseline"


def load_ctx():
    with open(CTX, encoding="utf-8") as fh:
        return json.load(fh)


def make_scratch():
    scratch = tempfile.mkdtemp(prefix="c19-ctl-", dir=tempfile.gettempdir())
    tok = os.path.join(scratch, "OWNER_TOKEN")
    return scratch, tok


def stage(scratch, closure):
    src = os.path.join(scratch, "src")
    os.makedirs(src, exist_ok=True)
    staged = {}
    for name, rec in closure.items():
        dst = os.path.join(src, name)
        shutil.copyfile(os.path.join(REPO, M.V_REL, name), dst)
        staged[name] = {"sha256": A.sha256_file(dst), "sizeBytes": os.path.getsize(dst)}
    return staged


def mint(ctx, scratch, token, inv_id, staged):
    # the LIVE subject, not the historical recording of it
    head = A.git(REPO, "rev-parse", "HEAD").strip()
    tree = A.git(REPO, "rev-parse", "HEAD^{tree}").strip()
    return A.mint_invocation(
        invocation_id=inv_id,
        scratch_root=scratch,
        scratch_token_path=token,
        subject_head=head,
        subject_tree=tree,
        staged=staged,
        steps=[dict(s) for s in ctx["steps"]],
        artefacts=json.loads(json.dumps(ctx["artefacts"])),
        comparator_argv=list(ctx["comparatorArgv"]),
        kind=KIND,
        root=REPO,
        cache={},
    )


def run_controls():
    os.makedirs(OUT, exist_ok=True)
    ctx = load_ctx()
    scratch, token = make_scratch()
    inv_id = "c19-ctl-" + uuid.uuid4().hex[:10]
    # the compiled oracle must live INSIDE this runner-owned scratch identity root
    src_oracle = ctx["artefacts"]["expected"]["executablePath"]
    obuild = os.path.join(scratch, "build")
    os.makedirs(obuild, exist_ok=True)
    dst = os.path.join(obuild, os.path.basename(src_oracle))
    shutil.copyfile(src_oracle, dst)
    ctx["artefacts"]["expected"]["executablePath"] = dst
    ctx["artefacts"]["expected"]["executableSha256"] = A.sha256_file(dst)
    ctx["artefacts"]["expected"]["executableSizeBytes"] = os.path.getsize(dst)
    ctx["artefacts"]["expected"]["executableName"] = os.path.basename(dst)
    with open(token, "w", encoding="utf-8") as fh:
        fh.write(inv_id + "\n")
    staged = stage(scratch, ctx["closure"])
    base_scratch = ctx["scratchRoot"]
    exp = os.path.join(base_scratch, "expected.raw")
    obs = os.path.join(base_scratch, "observed.raw")
    results = []
    return ctx, scratch, token, inv_id, staged, exp, obs, results


def probe(results, name, want, inv, e, o, expect_refuse=True):
    disp = A.Dispatcher()
    ok, reasons, _info = M.admit_c19(inv, e, o)
    hit = any(want in r for r in reasons)
    results.append({
        "control": name,
        "expectedReason": want,
        "refused": not ok,
        "reasonPresent": hit,
        "reasons": reasons,
        "comparatorDispatches": disp.count,
        "pass": (((not ok) and hit) if expect_refuse else ok) and disp.count == 0,
    })
    return ok


def main():
    ctx, scratch, token, inv_id, staged, exp, obs, results = run_controls()

    def fresh():
        return mint(ctx, scratch, token, inv_id, dict(staged))

    probe(results, "VALID-baseline", "", fresh(), exp, obs, expect_refuse=False)

    probe(results, "R1-coherent-relabel-serialized", "NO LIVE TRUSTED INVOCATION",
          {"invocationId": inv_id, "subjectHead": ctx["subjectHead"],
           "subjectTree": ctx["subjectTree"], "admitted": True}, exp, obs)

    class Fake:
        _seal = object()
    fake = Fake()
    fake.invocation_id = inv_id
    probe(results, "R1b-forged-seal-object", "NO LIVE TRUSTED INVOCATION", fake, exp, obs)

    i = fresh()
    i.artefacts["expected"]["executablePath"] = os.path.join(scratch, "build", "absent.js")
    probe(results, "R2-missing-executable", "is ABSENT on disk", i, exp, obs)

    stub = os.path.join(scratch, "core-stub.js")
    with open(stub, "w", encoding="utf-8") as fh:
        fh.write("module.exports = {};\n")
    i = fresh()
    i.artefacts["observed"]["executablePath"] = stub
    probe(results, "R3-core-stub-escapes-root", "escapes the admitted root", i, exp, obs)

    i = fresh()
    i.subject_head = "0" * 40
    probe(results, "S1-stale-subject", "subject changed since the invocation", i, exp, obs)

    i = fresh()
    del i.staged[sorted(i.staged.keys())[0]]
    probe(results, "C1-closure-missing-member", "MISSING required member", i, exp, obs)

    i = fresh()
    i.staged["opd01c9c2c19.bogus.dfy"] = {"sha256": "0" * 64, "sizeBytes": 1}
    probe(results, "C2-closure-extra-member", "UNEXPECTED extra member", i, exp, obs)

    victim = sorted(staged.keys())[0]
    vpath = os.path.join(scratch, "src", victim)
    with open(vpath, "rb") as fh:
        keep = fh.read()
    with open(vpath, "wb") as fh:
        fh.write(keep + b"\n// tampered\n")
    probe(results, "C3-closure-bytes-changed", "bytes CHANGED after staging", fresh(), exp, obs)
    os.remove(vpath)
    probe(results, "C4-closure-member-absent", "is ABSENT", fresh(), exp, obs)
    with open(vpath, "wb") as fh:
        fh.write(keep)

    return finish_controls(ctx, scratch, token, inv_id, staged, exp, obs, results, fresh)


def finish_controls(ctx, scratch, token, inv_id, staged, exp, obs, results, fresh):
    i = fresh()
    i.steps[0], i.steps[1] = i.steps[1], i.steps[0]
    probe(results, "T1-step-reordered", "step roster mismatch", i, exp, obs)

    i = fresh()
    i.steps.pop()
    probe(results, "T2-step-missing", "step roster mismatch", i, exp, obs)

    i = fresh()
    i.steps[1]["exit"] = 1
    probe(results, "T3-step-nonzero", "exited 1", i, exp, obs)

    i = fresh()
    i.kind = "positive-baseline"
    probe(results, "T4-p-plus-kind-relabel", "unknown invocation kind", i, exp, obs)

    i = fresh()
    i.artefacts["expected"]["sha256"] = "0" * 64
    probe(results, "A1-artefact-raw-sha-changed",
          "raw bytes are not the invocation artefact", i, exp, obs)

    i = fresh()
    i.artefacts["expected"]["executableName"] = "other.js"
    probe(results, "A2-artefact-executable-name",
          "ACTUAL executable name != recorded name", i, exp, obs)

    i = fresh()
    i.artefacts["observed"]["executableSizeBytes"] = 1
    probe(results, "A3-artefact-executable-size",
          "ACTUAL executable size != recorded size", i, exp, obs)

    probe(results, "X1-cross-run-raw-pair",
          "raw bytes are not the invocation artefact", fresh(), obs, exp)

    link = os.path.join(scratch, "oracle-link.js")
    if os.path.islink(link) or os.path.exists(link):
        os.remove(link)
    os.symlink(ctx["artefacts"]["expected"]["executablePath"], link)
    i = fresh()
    i.artefacts["expected"]["executablePath"] = link
    probe(results, "L1-symlink-executable", "executable is a symlink", i, exp, obs)

    i = fresh()
    i.comparator_argv = [a.replace(M.C19_COMP_REL, "tools/formal-verification/"
                                   "verification/opd01c9c2c17.p-minus-correspondence-comparator.ts")
                         for a in i.comparator_argv]
    probe(results, "V1-foreign-c17-comparator-argv", "does not invoke the C19 comparator",
          i, exp, obs)

    return report(ctx, inv_id, results, scratch, token, staged)


def report(ctx, inv_id, results, scratch, token, staged):
    out_dir = OUT
    os.makedirs(out_dir, exist_ok=True)

    dup = os.path.join(out_dir, "duplicate-context.json")
    with open(CTX, encoding="utf-8") as fh:
        raw = fh.read()
    with open(dup, "w", encoding="utf-8") as fh:
        fh.write(raw.replace('"invocationId":', '"invocationId": "x", "invocationId":', 1))
    strict = M.strict_documents(REC, dup)
    dup_ok = (strict["context"]["parsed"] is False
              and "DUPLICATE_JSON_KEYS" in strict["context"].get("error", ""))
    results.append({
        "control": "P1-duplicate-serialized-identity-key-same-value",
        "expectedReason": "DUPLICATE_JSON_KEYS",
        "refused": strict["context"]["parsed"] is False,
        "reasonPresent": dup_ok,
        "reasons": [strict["context"].get("error", "")],
        "comparatorDispatches": 0,
        "pass": dup_ok,
    })

    tam = os.path.join(out_dir, "tampered-receipt.json")
    with open(REC, encoding="utf-8") as fh:
        r = json.load(fh)
    r["admitted"] = True
    r["qualifyingGreen"] = True
    r["invocationId"] = "c19-forged-green"
    with open(tam, "w", encoding="utf-8") as fh:
        json.dump(r, fh, indent=2, sort_keys=True)
    off = A.offline_verify(
        tam, CTX,
        os.path.join(ctx["scratchRoot"], "expected.raw"),
        os.path.join(ctx["scratchRoot"], "observed.raw"))
    k1_ok = (off["qualifying"] is False
             and off["classification"] == "HISTORICAL_INTEGRITY_ONLY"
             and off["comparatorDispatches"] == 0)
    results.append({
        "control": "K1-tampered-seal-claims-green-serialized",
        "expectedReason": "HISTORICAL_INTEGRITY_ONLY + qualifying false + 0 dispatch",
        "refused": True,
        "reasonPresent": k1_ok,
        "reasons": [str(off["classification"]), str(off["qualifying"]),
                    str(off["comparatorDispatches"])],
        "comparatorDispatches": off["comparatorDispatches"],
        "pass": k1_ok,
    })

    # M1: the positive baseline's incumbent AFV loaded-module observation must
    # show the REAL compiled core and agents modules were loaded (no stub).
    mo = {}
    if os.path.isfile(SUM):
        with open(SUM, encoding="utf-8") as fh:
            mo = (json.load(fh) or {}).get("moduleObservation") or {}
    loaded_ids = mo.get("loadedIds") or []
    m1_ok = bool(mo.get("present")) and any("core" in x for x in loaded_ids) \
        and any("agents" in x for x in loaded_ids)
    results.append({
        "control": "M1-loaded-module-observation-real-core-and-agents",
        "expectedReason": "module observation present with loaded core + agents",
        "refused": True,
        "reasonPresent": m1_ok,
        "reasons": [str(mo.get("present")), str(loaded_ids)],
        "comparatorDispatches": 0,
        "pass": m1_ok,
    })

    dirt = os.path.join(REPO, "c19-control-dirty-probe.tmp")
    d1 = {"control": "D1-dirty-worktree",
          "expectedReason": "worktree is DIRTY at admission"}
    try:
        with open(dirt, "w", encoding="utf-8") as fh:
            fh.write("dirty\n")
        scr, tok = make_scratch()
        with open(tok, "w", encoding="utf-8") as fh:
            fh.write("c19-ctl-dirty\n")
        st = stage(scr, ctx["closure"])
        disp = A.Dispatcher()
        ok, reasons, _ = M.admit_c19(
            mint(ctx, scr, tok, "c19-ctl-dirty", st),
            os.path.join(ctx["scratchRoot"], "expected.raw"),
            os.path.join(ctx["scratchRoot"], "observed.raw"))
        d1.update({"refused": not ok, "reasons": reasons,
                   "reasonPresent": any(d1["expectedReason"] in x for x in reasons),
                   "comparatorDispatches": disp.count})
        d1["pass"] = (not ok) and d1["reasonPresent"] and disp.count == 0
    finally:
        if os.path.exists(dirt):
            os.remove(dirt)
    results.append(d1)

    summary = {
        "invocationId": inv_id,
        "subjectHead": ctx["subjectHead"],
        "subjectTree": ctx["subjectTree"],
        "controlCount": len(results),
        "passed": sum(1 for x in results if x.get("pass")),
        "failed": [x["control"] for x in results if not x.get("pass")],
        "totalComparatorDispatches": sum(x["comparatorDispatches"] for x in results),
        "controls": results,
    }
    with open(os.path.join(out_dir, "w3a-controls-summary.json"), "w",
              encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2, sort_keys=True)
    print("OPD01C9C2C19_W3A_CONTROLS|" + json.dumps(
        {k: v for k, v in summary.items() if k != "controls"}, sort_keys=True))
    return 0 if not summary["failed"] else 1


if __name__ == "__main__":
    sys.exit(main())
