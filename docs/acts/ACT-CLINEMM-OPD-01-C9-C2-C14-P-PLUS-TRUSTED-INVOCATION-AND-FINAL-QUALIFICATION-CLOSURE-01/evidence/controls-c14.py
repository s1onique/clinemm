#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C14 — R1/R2 closure controls (QUALIFICATION-ONLY).

Each control drives the C14 path with the exact transformation the frozen C13
checker FALSE-ACCEPTED, and requires a refusal with a named reason and ZERO
comparator dispatches.

usage: controls-c14.py <out-dir> <scratch-dir>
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

BASE = os.path.join(
    A.repo_root(),
    "docs/acts", A.C13_ACT_ID, "evidence", "w1-baseline")


def load(p):
    with open(p, encoding="utf-8") as fh:
        return json.load(fh)


def dump(p, obj):
    with open(p, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, indent=1, sort_keys=True)
        fh.write("\n")


def relabel(case_dir, head, tree, inv_id, scratch_root):
    os.makedirs(case_dir, exist_ok=True)
    for name in ("expected.raw", "observed.log"):
        shutil.copy2(os.path.join(BASE, name), os.path.join(case_dir, name))
    r = load(os.path.join(BASE, "receipt.json"))
    c = load(os.path.join(BASE, "invocation-context.json"))
    for d in (r, c):
        d["subjectHead"] = head
        d["subjectTree"] = tree
        d["invocationId"] = inv_id
    c["scratchRoot"] = scratch_root
    ctx = os.path.join(case_dir, "invocation-context.json")
    dump(ctx, c)
    r["invocationContextSha256"] = A.sha256_file(ctx)
    rc = os.path.join(case_dir, "receipt.json")
    dump(rc, r)
    return rc, ctx, os.path.join(case_dir, "expected.raw"), os.path.join(case_dir, "observed.log")


def main():
    out_dir, scratch = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(scratch, exist_ok=True)
    root = A.repo_root()
    head = A.git(root, "rev-parse", "HEAD").strip()
    tree = A.git(root, "rev-parse", "HEAD^{tree}").strip()
    results = []
    dispatcher = A.Dispatcher()

    # ---- R1: coherent relabelling of an old generation ---------------------
    r1_dir = os.path.join(scratch, "r1")
    rc, ctx, ex, ob = relabel(
        r1_dir, head, tree, "c14-ctl-no-generation-0000000000",
        os.path.join(scratch, "does-not-exist-scratch"))
    off = A.offline_verify(rc, ctx, ex, ob)
    ok_off, reasons_off, _ = A.admit("serialized-provenance", ex, ob)
    results.append({
        "case": "R1-coherent-relabel-absent-scratch",
        "offline_classification": off["classification"],
        "offline_qualifying": off["qualifying"],
        "offline_comparatorDispatches": off["comparatorDispatches"],
        "offline_documents_agree": {
            "receiptSha256MatchesContext": off["documents"].get("receiptSha256MatchesContext"),
            "invocationIdsAgree": off["documents"].get("invocationIdsAgree"),
        },
        "admit_with_serialized_provenance_accepted": ok_off,
        "admit_named_reason": reasons_off[0] if reasons_off else "",
        "comparatorDispatches": dispatcher.count,
        "result": "PASS" if (off["qualifying"] is False and not ok_off
                             and bool(reasons_off) and dispatcher.count == 0) else "FAIL",
    })

    # ---- R2: live invocation whose declared executable is ABSENT -----------
    live = tempfile.mkdtemp(prefix="c14ctl-live-", dir="/tmp")
    token = os.path.join(live, ".c14-owner-token")
    inv_id = "c14-ctl-live-absent-exec"
    with open(token, "w", encoding="utf-8") as fh:
        fh.write(inv_id + "\n")
    missing = os.path.join(live, "missing-oracle.js")
    exp_p = os.path.join(BASE, "expected.raw")
    obs_p = os.path.join(BASE, "observed.log")
    art = {
        "expected": {
            "sha256": A.sha256_file(exp_p),
            "sizeBytes": os.path.getsize(exp_p),
            "executableName": "missing-oracle.js",
            "executablePath": missing,
            "executableSha256": "a" * 64,
            "executableSizeBytes": 42,
        },
        "observed": {
            "sha256": A.sha256_file(obs_p),
            "sizeBytes": os.path.getsize(obs_p),
            "executableName": "missing-oracle.js",
            "executablePath": missing,
            "executableSha256": "a" * 64,
            "executableSizeBytes": 42,
        },
    }
    inv = A.mint_invocation(
        invocation_id=inv_id, scratch_root=live, scratch_token_path=token,
        subject_head=head, subject_tree=tree, staged={}, steps=[],
        artefacts=art, comparator_argv=[], kind="positive-baseline",
        root=root, cache=os.path.join(live, "nix-cache"))
    ok2, reasons2, _ = A.admit(inv, exp_p, obs_p)
    hit2 = any("ABSENT" in r for r in reasons2)
    results.append({
        "case": "R2-live-invocation-absent-executable",
        "minted_live_invocation": True,
        "declared_executable": "missing-oracle.js sha256=aaaa... size=42",
        "executable_exists_on_disk": os.path.isfile(missing),
        "admit_accepted": ok2,
        "admit_named_reason_present": hit2,
        "admit_reasons_excerpt": reasons2[:4],
        "comparatorDispatches": dispatcher.count,
        "result": "PASS" if (not ok2 and hit2 and dispatcher.count == 0) else "FAIL",
    })
    shutil.rmtree(live, ignore_errors=True)

    passed = sum(1 for r in results if r["result"] == "PASS")
    out = os.path.join(out_dir, "c14-r1-r2-refusal.json")
    dump(out, {
        "subjectHead": head, "subjectTree": tree,
        "results": results,
        "comparatorDispatches": dispatcher.count,
        "passed": passed, "total": len(results),
    })
    for r in results:
        print("%s|%s" % (r["case"], r["result"]))
    print("C14_REFUSAL_CONTROLS=%d/%d comparator_dispatches=%d"
          % (passed, len(results), dispatcher.count))
    print("REFUSAL_REPORT=%s" % out)
    return 0 if passed == len(results) and dispatcher.count == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
