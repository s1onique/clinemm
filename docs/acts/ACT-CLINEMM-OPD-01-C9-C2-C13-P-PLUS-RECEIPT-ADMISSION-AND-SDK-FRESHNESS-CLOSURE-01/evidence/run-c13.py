#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C13 — C13 qualification runner (QUALIFICATION-ONLY).

The runner INDEPENDENTLY OWNS THE INVOCATION CONTEXT. It is the trusted root
that the receipt is merely a hash-linked attestation of. It:

  * discovers clean committed source (git),
  * creates a fresh outside-repo scratch and an UNPREDICTABLE invocation id,
  * stages the exact tracked source closure and derives that closure itself,
  * launches the real dafny build / node / vitest steps,
  * retains actual process outputs and file identities at the boundaries,
  * admits ONLY the artefacts of that invocation, then — and only then —
    invokes the frozen C11 strict comparator exactly once.

usage:
  run-c13.py generate <out-dir> <positive-baseline|positive-replay>
  run-c13.py admit    <receipt> <context> <expected> <observed>
"""
import argparse
import hashlib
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
import c13_admission as A  # noqa: E402

V_REL = A.V_REL


def repo_root():
    return subprocess.check_output(
        ["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True
    ).strip()


def sha256_bytes(b):
    return hashlib.sha256(b).hexdigest()


def sh(path):
    return A.sha256_file(path)


def git(root, *a):
    return subprocess.check_output(["git", *a], cwd=root, text=True).strip()


class Runner:
    def __init__(self, root, kind, cache):
        self.root = root
        self.vdir = os.path.join(root, V_REL)
        self.kind = kind
        self.cache = cache
        self.steps = []

    def step(self, name, argv, cwd, out_path=None):
        """Run one real process; capture argv/cwd/exit and raw stdout+stderr."""
        t0 = time.time()
        env = dict(os.environ)
        if argv and argv[0] == "nix":
            # writable scratch cache: never the read-only global nix fetcher cache
            env["XDG_CACHE_HOME"] = self.cache
            # Dafny's JS target and its emitted program need bignumber.js from
            # the incumbent formal-verification node_modules (as C12's lib did).
            env["NODE_PATH"] = os.path.join(
                self.root, "tools/formal-verification/node_modules")
        proc = subprocess.run(argv, cwd=cwd, capture_output=True, text=True, env=env)
        raw = (proc.stdout or "") + (proc.stderr or "")
        rec = {
            "name": name,
            "argv": [str(x) for x in argv],
            "cwd": cwd,
            "exit": proc.returncode,
            "stdoutPath": out_path,
            "stdoutSha256": sha256_bytes(raw.encode()),
            "stdoutBytes": len(raw.encode()),
            "seconds": round(time.time() - t0, 2),
        }
        if out_path:
            with open(out_path, "w", encoding="utf-8") as fh:
                fh.write(raw)
        self.steps.append(rec)
        return proc.returncode, raw


C12_HARNESS = "opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy"
C11_HARNESS = "opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy"
C9_HARNESS = "opd01c9c2c9.registered-bound-start-successor.harness.dfy"
C11_TEST = "apps/vscode/src/sdk/__tests__/opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts"
C11_COMP = "tools/formal-verification/verification/opd01c9c2c11.p-plus-correspondence-comparator.ts"


def nix_cmd(root, inner):
    return ["nix", "develop", "path:" + os.path.join(root, "tools/formal-verification"),
            "--command"] + inner


def capture_toolchain(root, scratch):
    """Record the actual pinned tool paths/versions."""
    cache = os.path.join(scratch, "nix-cache")
    os.makedirs(cache, exist_ok=True)
    env = dict(os.environ, XDG_CACHE_HOME=cache)
    inner = ["bash", "-lc",
             "echo DAFNY=$(command -v dafny); dafny --version; "
             "echo Z3=$(command -v z3); z3 --version; "
             "echo NODE=$(command -v node); node --version"]
    proc = subprocess.run(nix_cmd(root, inner), capture_output=True, text=True, env=env)
    out = (proc.stdout or "") + (proc.stderr or "")
    tc = {
        "raw": out.strip(),
        "dafnyVersion": "",
        "z3Version": "",
        "nodeVersion": "",
        "exit": proc.returncode,
    }
    lines = [ln.strip() for ln in out.splitlines()]
    for i, s in enumerate(lines):
        if s.startswith("DAFNY="):
            tc["dafnyPath"] = s.split("=", 1)[1]
            # `dafny --version` prints a bare version on the following line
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


def stage_closure(root, scratch, closure):
    """Stage the EXACT tracked closure bytes into scratch (never edits repo)."""
    dest = os.path.join(scratch, "src")
    os.makedirs(dest, exist_ok=True)
    for name in closure:
        shutil.copy2(os.path.join(root, V_REL, name), os.path.join(dest, name))
    return dest


def capture_core_identity(root, cache):
    """Resolve the ACTUAL compiled @cline/core entry the extension loads.

    A package-name string is NOT executable identity: we resolve the real
    export entry, its realpath, its byte size and its SHA-256. The package
    declares only the `import` export condition, so the probe uses the ESM
    resolver from the actual extension context (apps/vscode).
    """
    probe = (
        "import fs from 'node:fs';"
        "let u;try{u=import.meta.resolve('@cline/core');}"
        "catch(e){console.log('PROBE_ERR='+e.message);process.exit(2);}"
        "const p=decodeURIComponent(new URL(u).pathname);"
        "const real=fs.realpathSync(p);"
        "console.log(JSON.stringify({entry:p,realpath:real}));"
    )
    env = dict(os.environ, XDG_CACHE_HOME=cache)
    proc = subprocess.run(
        nix_cmd(root, ["node", "--input-type=module", "-e", probe]),
        cwd=os.path.join(root, "apps/vscode"),
        capture_output=True, text=True, env=env)
    info = {"exit": proc.returncode, "raw": (proc.stdout or "").strip(),
            "stderr": (proc.stderr or "").strip()}
    entry = None
    if proc.returncode == 0 and info["raw"]:
        try:
            d = json.loads(info["raw"].splitlines()[-1])
            entry = d["realpath"]
        except Exception:  # noqa: BLE001
            entry = None
    if entry and os.path.isfile(entry):
        info.update({
            "name": os.path.basename(entry),
            "realpath": entry,
            "sha256": sh(entry),
            "sizeBytes": os.path.getsize(entry),
        })
    else:
        info.update({"name": "", "realpath": "", "sha256": "", "sizeBytes": 0})
    return info


def generate(out_dir, kind):
    root = repo_root()

    # ---- 1. clean, committed subject ------------------------------------
    if git(root, "status", "--porcelain=v1"):
        raise SystemExit("REFUSING_GENERATE: worktree is DIRTY")
    head = git(root, "rev-parse", "HEAD")
    tree = git(root, "rev-parse", "HEAD^{tree}")

    # ---- 2. fresh outside-repo scratch + unpredictable invocation id ----
    scratch = tempfile.mkdtemp(prefix="c13gen-", dir="/tmp")
    if os.path.realpath(scratch).startswith(os.path.realpath(root) + os.sep):
        raise SystemExit("scratch must be OUTSIDE the repository")
    invocation_id = "c13-" + kind + "-" + uuid.uuid4().hex
    r = Runner(root, kind, os.path.join(scratch, "nix-cache"))

    os.makedirs(out_dir, exist_ok=True)

    # ---- 3. toolchain identity ------------------------------------------
    tc = capture_toolchain(root, scratch)

    # ---- 4. derive + stage the exact source closure ----------------------
    rreasons = []
    closure = A.derive_closure(r.vdir, A.INVOKED_HARNESS_ROOTS, rreasons)
    if rreasons:
        raise SystemExit("CLOSURE_DERIVATION_FAILED: " + "; ".join(rreasons))
    staged = stage_closure(root, scratch, closure)

    # ---- 5. real dafny build + node for the oracle (C12 harness) ---------
    build = os.path.join(scratch, "base")
    os.makedirs(build, exist_ok=True)
    bc12, _ = r.step(
        "dafny_build_c12",
        nix_cmd(root, ["dafny", "build", "--target:js",
                       "-o", os.path.join(build, "c12p"), C12_HARNESS]),
        staged, out_path=os.path.join(out_dir, "build.c12.log"))
    c12js = os.path.join(build, "c12p.js")
    expected_raw = os.path.join(out_dir, "expected.raw")
    nr12, _ = r.step(
        "node_c12",
        nix_cmd(root, ["node", c12js]) if os.path.isfile(c12js) else ["false"],
        staged, out_path=expected_raw)

    # ---- 6. C11 compatibility oracle (byte conservation) -----------------
    bc11, _ = r.step(
        "dafny_build_c11",
        nix_cmd(root, ["dafny", "build", "--target:js",
                       "-o", os.path.join(build, "c11p"), C11_HARNESS]),
        staged, out_path=os.path.join(out_dir, "build.c11.log"))
    c11js = os.path.join(build, "c11p.js")
    expected_c11 = os.path.join(out_dir, "expected.c11.raw")
    nr11, _ = r.step(
        "node_c11",
        nix_cmd(root, ["node", c11js]) if os.path.isfile(c11js) else ["false"],
        staged, out_path=expected_c11)

    # ---- 7. C9 conservation harness build --------------------------------
    bc9, _ = r.step(
        "dafny_build_c9",
        nix_cmd(root, ["dafny", "build", "--target:js",
                       "-o", os.path.join(build, "c9p"), C9_HARNESS]),
        staged, out_path=os.path.join(out_dir, "build.c9.log"))

    # ---- 8. real witness in the incumbent Vitest -------------------------
    observed_log = os.path.join(out_dir, "observed.log")
    bun = os.path.join(os.path.expanduser("~"), ".bun/bin/bun")
    vr, _ = r.step(
        "vitest_c11_witness",
        [bun, "x", "vitest", "run", "--root", "apps/vscode", C11_TEST],
        root, out_path=observed_log)

    # ---- 9. actual compiled core executable identity ---------------------
    core = capture_core_identity(root, r.cache)
    return _assemble(root, r, out_dir, kind, head, tree, scratch, invocation_id,
                     tc, closure, staged, artefacts_pack(
                         expected_raw, c12js, "c12p.js", observed_log, core),
                     expected_raw, observed_log, core)


def artefacts_pack(expected_raw, c12js, exe_name, observed_log, core):
    def sha_or_empty(p):
        return sh(p) if (p and os.path.isfile(p)) else ""

    def size_or_zero(p):
        return os.path.getsize(p) if (p and os.path.isfile(p)) else 0

    return {
        "expected": {
            "sha256": sha_or_empty(expected_raw),
            "sizeBytes": size_or_zero(expected_raw),
            "executableName": exe_name,
            "executableSha256": sha_or_empty(c12js),
            "executableSizeBytes": size_or_zero(c12js),
        },
        "observed": {
            "sha256": sha_or_empty(observed_log),
            "sizeBytes": size_or_zero(observed_log),
            "executableName": core.get("name", ""),
            "executableSha256": core.get("sha256", ""),
            "executableSizeBytes": core.get("sizeBytes", 0),
        },
    }


def _assemble(root, r, out_dir, kind, head, tree, scratch, invocation_id, tc,
              closure, staged, artefacts, expected_raw, observed_log, core):
    bun = os.path.join(os.path.expanduser("~"), ".bun/bin/bun")
    comp_argv = [bun, os.path.join(root, C11_COMP), expected_raw, observed_log]

    context = {
        "schemaVersion": A.SCHEMA_CONTEXT,
        "actId": A.ACT_ID,
        "invocationId": invocation_id,
        "subjectHead": head,
        "subjectTree": tree,
        "subjectClean": True,
        "scratchRoot": scratch,
        "toolchain": tc,
        "steps": r.steps,
        "artefacts": artefacts,
        "comparatorArgv": comp_argv,
        "generationKind": kind,
    }
    context_path = os.path.join(out_dir, "invocation-context.json")
    with open(context_path, "w", encoding="utf-8") as fh:
        json.dump(context, fh, indent=1, sort_keys=True)
        fh.write("\n")

    participants = {}
    for rel in sorted(A.expected_participants(r.vdir, [])[0]):
        abs_p = os.path.join(root, rel)
        participants[rel] = {
            "sha256": sh(abs_p) if os.path.isfile(abs_p) else "",
            "sizeBytes": os.path.getsize(abs_p) if os.path.isfile(abs_p) else 0,
        }
    receipt = {
        "schemaVersion": A.SCHEMA_RECEIPT,
        "actId": A.ACT_ID,
        "invocationId": invocation_id,
        "invocationContextSha256": sh(context_path),
        "subjectHead": head,
        "subjectTree": tree,
        "participants": participants,
        "closure": {c: sh(os.path.join(root, V_REL, c)) for c in closure},
        "artefacts": artefacts,
        "toolchain": tc,
        "stepExits": {s["name"]: s["exit"] for s in r.steps},
        "comparatorArgv": comp_argv,
        "generationKind": kind,
    }
    receipt_path = os.path.join(out_dir, "receipt.json")
    with open(receipt_path, "w", encoding="utf-8") as fh:
        json.dump(receipt, fh, indent=1, sort_keys=True)
        fh.write("\n")

    print("GENERATION_KIND=%s" % kind)
    print("INVOCATION_ID=%s" % invocation_id)
    print("SUBJECT_HEAD=%s" % head)
    print("SUBJECT_TREE=%s" % tree)
    print("SCRATCH=%s" % scratch)
    print("CLOSURE_COUNT=%d" % len(closure))
    print("STEP_EXITS=%s" % json.dumps({s["name"]: s["exit"] for s in r.steps}, sort_keys=True))
    print("EXPECTED_SHA256=%s" % artefacts["expected"]["sha256"])
    print("OBSERVED_SHA256=%s" % artefacts["observed"]["sha256"])
    print("CORE_EXECUTABLE=%s sha256=%s size=%s"
          % (core.get("name"), core.get("sha256"), core.get("sizeBytes")))
    print("RECEIPT=%s" % receipt_path)
    print("CONTEXT=%s" % context_path)
    return 0


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("generate")
    g.add_argument("out_dir")
    g.add_argument("kind", choices=["positive-baseline", "positive-replay"])
    a = sub.add_parser("admit")
    a.add_argument("receipt")
    a.add_argument("context")
    a.add_argument("expected")
    a.add_argument("observed")
    args = ap.parse_args()
    if args.cmd == "generate":
        return generate(args.out_dir, args.kind)
    ok, reasons, info = A.admit(repo_root(), args.receipt, args.context,
                                args.expected, args.observed)
    if ok:
        print("ADMISSION_ACCEPTED=%s" % json.dumps(info, sort_keys=True))
        return 0
    print("ADMISSION_REFUSED")
    for x in reasons:
        print("  - " + x)
    return 1


if __name__ == "__main__":
    sys.exit(main())
