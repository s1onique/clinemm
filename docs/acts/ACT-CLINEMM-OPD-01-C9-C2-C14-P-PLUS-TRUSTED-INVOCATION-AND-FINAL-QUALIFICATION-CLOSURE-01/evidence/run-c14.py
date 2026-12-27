#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C14 — single controlled qualification invocation.

ONE run performs the whole path and dispatches the frozen comparator ONCE:

  committed clean subject -> runner-owned fresh scratch/context -> stage actual
  source -> dafny build -> execute actual JS -> run actual Vitest witness (with
  the incumbent in-process @cline/core module observation) -> capture/validate
  actual artefacts -> admit in the SAME invocation -> dispatch comparator ONCE
  -> recheck bytes/identity -> persist receipt + raw + verdict.

`offline-verify` exists only for historical integrity reading and is
HISTORICAL_INTEGRITY_ONLY: it never dispatches the comparator and never returns a
qualifying verdict.

usage:
  run-c14.py qualify        <out-dir> <kind>
  run-c14.py offline-verify <receipt> <context> <expected.raw> <observed.log>
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import c14_admission as A  # noqa: E402


def nix_cmd(root, inner):
    return ["nix", "develop", "path:" + os.path.join(root, "tools/formal-verification"),
            "--command"] + inner


def capture_toolchain(root, scratch):
    cache = os.path.join(scratch, "nix-cache")
    os.makedirs(cache, exist_ok=True)
    env = dict(os.environ, XDG_CACHE_HOME=cache)
    inner = ["bash", "-lc",
             "echo DAFNY=$(command -v dafny); dafny --version; "
             "echo Z3=$(command -v z3); z3 --version; "
             "echo NODE=$(command -v node); node --version"]
    proc = subprocess.run(nix_cmd(root, inner), capture_output=True, text=True, env=env)
    raw = (proc.stdout or "") + (proc.stderr or "")
    tc = {"raw": raw.strip(), "dafnyVersion": "", "z3Version": "",
          "nodeVersion": "", "exit": proc.returncode}
    lines = [ln.strip() for ln in raw.splitlines()]
    for i, s in enumerate(lines):
        if s.startswith("DAFNY="):
            tc["dafnyPath"] = s.split("=", 1)[1]
            for nxt in lines[i + 1:i + 3]:
                if nxt and all(ch.isdigit() or ch == "." for ch in nxt):
                    tc["dafnyVersion"] = nxt
                    break
        if s.startswith("Z3="):
            tc["z3Path"] = s.split("=", 1)[1]
        if s.startswith("NODE="):
            tc["nodePath"] = s.split("=", 1)[1]
        if s.startswith("Z3 version"):
            tc["z3Version"] = s
        if s.startswith("v2") and not tc["nodeVersion"]:
            tc["nodeVersion"] = s
    return tc


class Runner:
    """Runs the real processes for one invocation and keeps their provenance."""

    def __init__(self, root, scratch, out_dir):
        self.root = root
        self.scratch = scratch
        self.out_dir = out_dir
        self.cache = os.path.join(scratch, "nix-cache")
        os.makedirs(self.cache, exist_ok=True)
        self.steps = []

    def step(self, name, argv, cwd, out_path=None, extra_env=None):
        t0 = time.time()
        env = dict(os.environ, XDG_CACHE_HOME=self.cache)
        env["NODE_PATH"] = os.path.join(self.root, "tools/formal-verification/node_modules")
        if extra_env:
            env.update(extra_env)
        proc = subprocess.run(argv, cwd=cwd, capture_output=True, text=True, env=env)
        raw = (proc.stdout or "") + (proc.stderr or "")
        rec = {
            "name": name,
            "argv": [str(x) for x in argv],
            "cwd": cwd,
            "exit": proc.returncode,
            "stdoutPath": out_path,
            "stdoutSha256": A.sha256_bytes(raw.encode()),
            "stdoutBytes": len(raw.encode()),
            "seconds": round(time.time() - t0, 2),
        }
        if out_path:
            with open(out_path, "w", encoding="utf-8") as fh:
                fh.write(raw)
        self.steps.append(rec)
        return proc.returncode, raw


def _count_core_loads(obs_file, accepted_ids):
    """Count the ACTUAL Vitest module-runner LOADED/TRANSFORMED events for the
    admitted compiled @cline/core executable (alias path or its realpath)."""
    if not os.path.isfile(obs_file):
        return 0
    n = 0
    with open(obs_file, encoding="utf-8") as fh:
        for line in fh:
            try:
                rec = json.loads(line)
            except Exception:  # noqa: BLE001
                continue
            if rec.get("kind") in ("LOADED", "TRANSFORMED") and rec.get("id") in accepted_ids:
                n += 1
    return n


def qualify(out_dir, kind):
    root = A.repo_root()
    bun = os.path.join(os.path.expanduser("~"), ".bun/bin/bun")
    if A.git(root, "status", "--porcelain=v1").strip():
        print("REFUSED_GENERATE_DIRTY_WORKTREE")
        return 1
    if A._inside(os.path.realpath(out_dir), os.path.realpath(root)):
        print("REFUSED_OUT_DIR_INSIDE_REPO (would dirty the admitted subject)")
        return 1
    os.makedirs(out_dir, exist_ok=True)
    head = A.git(root, "rev-parse", "HEAD").strip()
    tree = A.git(root, "rev-parse", "HEAD^{tree}").strip()
    scratch = tempfile.mkdtemp(prefix="c14gen-", dir="/tmp")
    invocation_id = "c14-%s-%s" % (kind, uuid.uuid4().hex)
    token = os.path.join(scratch, ".c14-owner-token")
    with open(token, "w", encoding="utf-8") as fh:
        fh.write(invocation_id + "\n")

    r = Runner(root, scratch, out_dir)
    tc = capture_toolchain(root, scratch)

    c13 = A.c13_helpers()
    reasons = []
    closure = c13.derive_closure(os.path.join(root, A.V_REL),
                                 A.INVOKED_HARNESS_ROOTS, reasons)
    if reasons:
        print("CLOSURE_DERIVATION_FAILED: " + "; ".join(reasons))
        return 1
    src = os.path.join(scratch, "src")
    os.makedirs(src, exist_ok=True)
    staged = {}
    for name in closure:
        s = os.path.join(root, A.V_REL, name)
        shutil.copy2(s, os.path.join(src, name))
        staged[name] = {"sha256": A.sha256_file(s), "sizeBytes": os.path.getsize(s)}

    build = os.path.join(scratch, "base")
    os.makedirs(build, exist_ok=True)
    core_real = os.path.realpath(os.path.join(root, A.CORE_DIST_REL))
    core_alias = os.path.join(root, "apps/vscode/node_modules/@cline/core/dist/index.js")
    accepted_core_ids = {core_real, core_alias}
    route_cfg = os.path.join(root, "apps/vscode/vitest.config.opd01c9c2c14.ts")
    if not os.path.isfile(route_cfg):
        print("REFUSED_GENERATE_MISSING_QUALIFICATION_ROUTE_CONFIG: %s" % route_cfg)
        return 1
    obs_file = os.path.join(out_dir, "module-observation.jsonl")
    if os.path.isfile(obs_file):
        os.remove(obs_file)
    obs_env = {
        "AFV_C2_MODULE_OBSERVATION_FILE": obs_file,
        "AFV_C2_MODULE_OBSERVATION_TARGETS": json.dumps(sorted(accepted_core_ids)),
    }

    if kind in ("positive-baseline", "positive-replay"):
        expected_raw = os.path.join(out_dir, "expected.raw")
        observed_log = os.path.join(out_dir, "observed.log")
        r.step("dafny_build_c12", nix_cmd(root, [
            "dafny", "build", "--target:js", "-o", os.path.join(build, "c12p"),
            A.C12_HARNESS]), src, out_path=os.path.join(out_dir, "build.c12.log"))
        c12js = os.path.join(build, "c12p.js")
        r.step("node_c12", nix_cmd(root, ["node", c12js]) if os.path.isfile(c12js)
               else ["false"], src, out_path=expected_raw)
        r.step("dafny_build_c11", nix_cmd(root, [
            "dafny", "build", "--target:js", "-o", os.path.join(build, "c11p"),
            A.C11_HARNESS]), src, out_path=os.path.join(out_dir, "build.c11.log"))
        c11js = os.path.join(build, "c11p.js")
        r.step("node_c11", nix_cmd(root, ["node", c11js]) if os.path.isfile(c11js)
               else ["false"], src, out_path=os.path.join(out_dir, "expected.c11.raw"))
        r.step("dafny_build_c9", nix_cmd(root, [
            "dafny", "build", "--target:js", "-o", os.path.join(build, "c9p"),
            A.C9_HARNESS]), src, out_path=os.path.join(out_dir, "build.c9.log"))
        r.step("vitest_c11_witness",
               [bun, "x", "vitest", "run", "--config", route_cfg,
                "--root", "apps/vscode", A.C11_TEST],
               root, out_path=observed_log, extra_env=obs_env)
        exe_name, exe_path = "c12p.js", c12js
        comp = os.path.join(root, A.C11_COMP_REL)
    else:  # c9-conservation
        expected_raw = os.path.join(out_dir, "expected_c9.raw")
        observed_log = os.path.join(out_dir, "observed_c9.log")
        r.step("dafny_build_c9", nix_cmd(root, [
            "dafny", "build", "--target:js", "-o", os.path.join(build, "c9p"),
            A.C9_HARNESS]), src, out_path=os.path.join(out_dir, "build.c9.log"))
        c9js = os.path.join(build, "c9p.js")
        r.step("node_c9", nix_cmd(root, ["node", c9js]) if os.path.isfile(c9js)
               else ["false"], src, out_path=expected_raw)
        r.step("vitest_c9_witness",
               [bun, "x", "vitest", "run", "--config", route_cfg,
                "--root", "apps/vscode", A.C9_TEST],
               root, out_path=observed_log, extra_env=obs_env)
        exe_name, exe_path = "c9p.js", c9js
        comp = os.path.join(root, A.C9_COMP_REL)

    core_loads = _count_core_loads(obs_file, core_real)
    return _assemble(root, r, out_dir, kind, head, tree, scratch, invocation_id,
                     tc, staged, exe_name, exe_path, expected_raw, observed_log,
                     core_real, comp, bun, core_loads)


def _art(raw_path, exe_name, exe_path):
    return {
        "sha256": A.sha256_file(raw_path) if os.path.isfile(raw_path) else "",
        "sizeBytes": os.path.getsize(raw_path) if os.path.isfile(raw_path) else 0,
        "executableName": exe_name,
        "executablePath": exe_path,
        "executableSha256": A.sha256_file(exe_path) if os.path.isfile(exe_path) else "",
        "executableSizeBytes": os.path.getsize(exe_path) if os.path.isfile(exe_path) else 0,
    }


def _assemble(root, r, out_dir, kind, head, tree, scratch, invocation_id, tc,
              staged, exe_name, exe_path, expected_raw, observed_log, core_real,
              comp, bun, core_loads):
    comp_argv = [bun, comp, expected_raw, observed_log]
    artefacts = {
        "expected": _art(expected_raw, exe_name, exe_path),
        "observed": _art(observed_log, os.path.basename(core_real), core_real),
    }
    inv = A.mint_invocation(
        invocation_id=invocation_id, scratch_root=scratch,
        scratch_token_path=os.path.join(scratch, ".c14-owner-token"),
        subject_head=head, subject_tree=tree, staged=staged, steps=r.steps,
        artefacts=artefacts, comparator_argv=comp_argv, kind=kind, root=root,
        cache=r.cache)

    dispatcher = A.Dispatcher()
    ok, reasons, info = A.admit(inv, expected_raw, observed_log)
    report = {
        "invocationId": invocation_id, "kind": kind,
        "subjectHead": head, "subjectTree": tree, "scratchRoot": scratch,
        "toolchain": tc, "steps": r.steps, "artefacts": artefacts,
        "comparatorArgv": comp_argv, "coreLoadsInVitestProcess": core_loads,
        "admission": {"accepted": ok, "reasons": reasons}, "info": info,
        "comparatorDispatches": 0, "verdict": None,
    }
    if not ok:
        report["disposition"] = "ADMISSION_REFUSED"
        _persist(out_dir, report, inv, comp_argv)
        print("ADMISSION_REFUSED")
        for x in reasons[:8]:
            print("  - " + x)
        return 1
    if core_loads <= 0:
        report["admission"]["accepted"] = False
        report["admission"]["reasons"] = [
            "NO ACTUAL VITEST MODULE-RUNNER LOAD of the compiled @cline/core was "
            "observed in the witness process (executable identity unbound)"]
        report["disposition"] = "ADMISSION_REFUSED"
        _persist(out_dir, report, inv, comp_argv)
        print("ADMISSION_REFUSED: no in-process @cline/core load observed")
        return 1

    rec, raw, post = dispatcher.dispatch(
        inv, expected_raw, observed_log, comp_argv,
        out_path=os.path.join(out_dir, "verdict.log"))
    report["comparatorDispatches"] = dispatcher.count
    report["verdict"] = rec
    report["disposition"] = "QUALIFIED" if (rec["exit"] == 0 and not post) else "NOT_GREEN"
    _persist(out_dir, report, inv, comp_argv)
    print("COMPARATOR_EXIT=%s dispatches=%d recheckAfter=%s"
          % (rec["exit"], dispatcher.count, post))
    print("DISPOSITION=%s" % report["disposition"])
    return 0 if report["disposition"] == "QUALIFIED" else 1


def _persist(out_dir, report, inv, comp_argv):
    """Persist the attestation pair. It is NOT its own authority."""
    ctx = {
        "schemaVersion": A.SCHEMA_CONTEXT, "actId": A.ACT_ID,
        "invocationId": inv.invocation_id, "subjectHead": inv.subject_head,
        "subjectTree": inv.subject_tree, "subjectClean": True,
        "scratchRoot": inv.scratch_root, "toolchain": report["toolchain"],
        "steps": inv.steps, "artefacts": inv.artefacts,
        "comparatorArgv": comp_argv, "kind": inv.kind,
    }
    ctx_path = os.path.join(out_dir, "invocation-context.json")
    with open(ctx_path, "w", encoding="utf-8") as fh:
        json.dump(ctx, fh, indent=1, sort_keys=True)
        fh.write("\n")
    receipt = {
        "schemaVersion": A.SCHEMA_RECEIPT, "actId": A.ACT_ID,
        "invocationId": inv.invocation_id,
        "invocationContextSha256": A.sha256_file(ctx_path),
        "subjectHead": inv.subject_head, "subjectTree": inv.subject_tree,
        "staged": inv.staged, "artefacts": inv.artefacts,
        "toolchain": report["toolchain"],
        "stepExits": {s["name"]: s["exit"] for s in inv.steps},
        "comparatorArgv": comp_argv, "kind": inv.kind,
        "disposition": report["disposition"],
        "comparatorDispatches": report["comparatorDispatches"],
    }
    with open(os.path.join(out_dir, "receipt.json"), "w", encoding="utf-8") as fh:
        json.dump(receipt, fh, indent=1, sort_keys=True)
        fh.write("\n")
    with open(os.path.join(out_dir, "run-report.json"), "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=1, sort_keys=True)
        fh.write("\n")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    q = sub.add_parser("qualify")
    q.add_argument("out_dir")
    q.add_argument("kind", choices=["positive-baseline", "positive-replay",
                                    "c9-conservation"])
    o = sub.add_parser("offline-verify")
    o.add_argument("receipt")
    o.add_argument("context")
    o.add_argument("expected")
    o.add_argument("observed")
    a = ap.parse_args()
    if a.cmd == "qualify":
        return qualify(a.out_dir, a.kind)
    out = A.offline_verify(a.receipt, a.context, a.expected, a.observed)
    print(json.dumps(out, indent=1, sort_keys=True))
    print("OFFLINE_CLASSIFICATION=%s qualifying=%s dispatches=%d"
          % (out["classification"], out["qualifying"], out["comparatorDispatches"]))
    return 2  # never a qualifying exit


if __name__ == "__main__":
    sys.exit(main())
