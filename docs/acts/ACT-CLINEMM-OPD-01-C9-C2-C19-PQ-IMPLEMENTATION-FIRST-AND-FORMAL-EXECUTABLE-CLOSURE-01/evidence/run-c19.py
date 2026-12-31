#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C19 — VERSIONED C19 Pq trusted-invocation RUNNER.

One real, fresh, in-process qualification run:

  scratch (runner-owned, outside repo, token) -> stage exact committed closure
  -> dafny_build_c19 (real compiled oracle) -> node_c19_oracle (expected rows)
  -> vitest_c19_witness (real observed rows) -> mint_invocation (C14 token)
  -> admit_c19 -> Dispatcher.dispatch EXACTLY ONCE -> receipt + context.

offline/serialized provenance is HISTORICAL_INTEGRITY_ONLY and never qualifying.
No production, formal-model, C14/C15/C17 or shared-registry mutation.
QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import uuid

sys.dont_write_bytecode = True  # never dirty the repo with __pycache__

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import c19_admission as M  # noqa: E402

A = M.A
REPO = M.ROOT
BUN = os.path.expanduser("~/.bun/bin/bun")
FV = os.path.join(REPO, "tools", "formal-verification")
V_REL = M.V_REL
NODE_PATH = os.path.join(FV, "node_modules")
NIX_CACHE = os.path.join(tempfile.gettempdir(), "c19-nix-cache")
OUTDIR = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.join(HERE, "w3a")
KIND = sys.argv[1] if len(sys.argv) > 1 else "c19-positive-baseline"


def sh(argv, cwd, env=None):
    e = dict(os.environ)
    e["NODE_PATH"] = NODE_PATH
    # writable Nix cache OUTSIDE the repo (host cache is read-only)
    e["XDG_CACHE_HOME"] = NIX_CACHE
    os.makedirs(NIX_CACHE, exist_ok=True)
    if env:
        e.update(env)
    p = subprocess.run(argv, cwd=cwd, env=e, capture_output=True, text=True)
    return p.returncode, (p.stdout or "") + (p.stderr or ""), [str(x) for x in argv]


def main():
    os.makedirs(OUTDIR, exist_ok=True)
    inv_id = "c19-" + KIND + "-" + uuid.uuid4().hex[:12]
    scratch = tempfile.mkdtemp(prefix="c19-runner-", dir="/tmp")
    token = os.path.join(scratch, "OWNER_TOKEN")
    with open(token, "w", encoding="utf-8") as fh:
        fh.write(inv_id + "\n")
    src = os.path.join(scratch, "src")
    build = os.path.join(scratch, "build")
    os.makedirs(src)
    os.makedirs(build)

    head = A.git(REPO, "rev-parse", "HEAD").strip()
    tree = A.git(REPO, "rev-parse", "HEAD^{tree}").strip()
    roster, dreasons = M.derive_closure(os.path.join(REPO, V_REL), M.C19_INVOKED_HARNESS_ROOTS)
    if dreasons:
        raise SystemExit("closure derivation failed: %s" % dreasons)

    staged = {}
    for name in roster:
        s = os.path.join(REPO, V_REL, name)
        d = os.path.join(src, name)
        shutil.copyfile(s, d)
        staged[name] = {"sha256": A.sha256_file(d), "sizeBytes": os.path.getsize(d)}

    steps = []

    def step(name, argv, cwd, env=None):
        rc, out, av = sh(argv, cwd, env)
        steps.append({"name": name, "argv": av, "cwd": cwd, "exit": rc})
        with open(os.path.join(OUTDIR, "step-%s.log" % name), "w", encoding="utf-8") as fh:
            fh.write(out)
        return rc, out

    # 1. compiled oracle
    js_out = os.path.join(build, "c19oracle")
    rc, out = step("dafny_build_c19", [
        "nix", "develop", "path:" + FV, "--command", "dafny", "build",
        "--target:js", "--output:" + js_out, os.path.join(src, M.C19_HARNESS),
    ], build)
    if rc != 0:
        raise SystemExit("dafny_build_c19 failed: %s" % out[-4000:])
    compiled = js_out if js_out.endswith(".js") else js_out + ".js"
    if not os.path.isfile(compiled):
        raise SystemExit("compiled oracle absent: %s" % compiled)

    # 2. expected rows from the compiled oracle
    expected_path = os.path.join(scratch, "expected.raw")
    rc, out = step("node_c19_oracle", [
        "nix", "develop", "path:" + FV, "--command", "node", compiled,
    ], build)
    if rc != 0:
        raise SystemExit("node_c19_oracle failed: %s" % out[-4000:])
    with open(expected_path, "w", encoding="utf-8") as fh:
        fh.write(out)

    # 3. real witness (observed rows)
    observed_path = os.path.join(scratch, "observed.raw")
    # incumbent AFV module-consumption observation (env-gated, DEFAULT OFF):
    # proves the REAL test process loaded the compiled core, not the base stub,
    # and binds the actual agents runtime module too.
    core_real = os.path.realpath(os.path.join(REPO, M.CORE_DIST_REL))
    core_alias = os.path.join(REPO, "apps/vscode/node_modules/@cline/core/dist/index.js")
    agents_real = os.path.realpath(os.path.join(REPO, "sdk/packages/agents/dist/index.js"))
    agents_alias = os.path.join(REPO, "apps/vscode/node_modules/@cline/agents/dist/index.js")
    targets = sorted({p for p in (core_real, core_alias, agents_real, agents_alias)
                      if os.path.exists(p)})
    obs_file = os.path.join(OUTDIR, "module-observation.jsonl")
    if os.path.isfile(obs_file):
        os.remove(obs_file)
    obs_env = {
        "AFV_C2_MODULE_OBSERVATION_FILE": obs_file,
        "AFV_C2_MODULE_OBSERVATION_TARGETS": json.dumps(targets),
    }
    rc, out = step("vitest_c19_witness", [
        BUN, "x", "vitest", "run", "--config", os.path.basename(M.C19_CONFIG_REL),
        "src/sdk/__tests__/" + os.path.basename(M.C19_TEST_REL),
    ], os.path.join(REPO, "apps", "vscode"), env=obs_env)
    if rc != 0:
        raise SystemExit("vitest_c19_witness failed: %s" % out[-4000:])
    with open(observed_path, "w", encoding="utf-8") as fh:
        fh.write(out)
    return finish(inv_id, scratch, token, build, src, staged, steps, head, tree,
                  expected_path, observed_path, compiled)


def _art(raw_path, exe_path):
    return {
        "sha256": A.sha256_file(raw_path),
        "sizeBytes": os.path.getsize(raw_path),
        "executableName": os.path.basename(os.path.realpath(exe_path)),
        "executablePath": exe_path,
        "executableSha256": A.sha256_file(exe_path),
        "executableSizeBytes": os.path.getsize(exe_path),
    }


def module_observation():
    """Summarize the incumbent AFV module-consumption observation file."""
    of = os.path.join(OUTDIR, "module-observation.jsonl")
    if not os.path.isfile(of):
        return {"file": of, "present": False}
    events, loaded = {}, []
    try:
        with open(of, encoding="utf-8") as fh:
            lines = fh.read().splitlines()
    except Exception as exc:  # noqa: BLE001
        return {"file": of, "present": True, "parseError": str(exc)}
    for line in lines:
        line = line.strip()
        if not line:
            continue
        try:
            rec = json.loads(line)
        except Exception:  # noqa: BLE001
            events["<unparsed>"] = events.get("<unparsed>", 0) + 1
            continue
        kind = rec.get("event") or rec.get("kind") or "<unknown>"
        events[kind] = events.get(kind, 0) + 1
        if str(kind).upper().startswith("LOADED"):
            loaded.append(rec.get("id") or rec.get("path") or "")
    return {
        "file": of,
        "present": True,
        "sha256": A.sha256_file(of),
        "sizeBytes": os.path.getsize(of),
        "events": events,
        "loadedIds": sorted({x for x in loaded if x}),
        "sampleKeys": sorted(json.loads(lines[0]).keys()) if lines else [],
    }


def finish(inv_id, scratch, token, build, src, staged, steps, head, tree,
           expected_path, observed_path, compiled):
    core_dist = os.path.join(REPO, M.CORE_DIST_REL)
    artefacts = {
        "expected": _art(expected_path, compiled),
        "observed": _art(observed_path, core_dist),
    }
    comparator = os.path.join(REPO, M.C19_COMP_REL)
    comparator_argv = [BUN, "run", M.C19_COMP_REL, expected_path, observed_path]

    inv = A.mint_invocation(
        invocation_id=inv_id,
        scratch_root=scratch,
        scratch_token_path=token,
        subject_head=head,
        subject_tree=tree,
        staged=staged,
        steps=steps,
        artefacts=artefacts,
        comparator_argv=comparator_argv,
        kind=KIND,
        root=REPO,
        cache={"buildDir": build, "srcDir": src},
    )

    ok, reasons, info = M.admit_c19(inv, expected_path, observed_path)

    verdict = {"admitted": ok, "reasons": reasons, "info": info,
               "comparatorDispatches": 0, "comparator": None,
               "qualifying": False, "classification": "REFUSED"}
    if ok and os.path.isfile(comparator):
        disp = A.Dispatcher()
        rec, raw, post = disp.dispatch(
            inv, expected_path, observed_path, comparator_argv,
            out_path=os.path.join(OUTDIR, "%s-verdict.log" % KIND))
        verdict["comparatorDispatches"] = disp.count
        verdict["comparator"] = rec
        verdict["recheckAfter"] = post
        verdict["qualifyingGreen"] = (
            disp.count == 1 and rec["exit"] == 0 and not post
            and "OPD01C9C2C19_COMPARATOR_VERDICT|ok=true" in raw
            and "OPD01C9C2C19_COMPARATOR_MISMATCHES|count=0" in raw)
        verdict["classification"] = "QUALIFYING_LIVE_INVOCATION"
    else:
        if not os.path.isfile(comparator):
            verdict["reasons"] = reasons + ["C19 comparator is ABSENT"]
    return _write_records(inv_id, scratch, staged, steps, head, tree, artefacts,
                          comparator_argv, ok, reasons, verdict, KIND, OUTDIR)


def _write_records(inv_id, scratch, staged, steps, head, tree, artefacts,
                   comparator_argv, ok, reasons, verdict, kind, outdir):
    receipt = {
        "schema": M.SCHEMA_RECEIPT,
        "actId": M.ACT_ID,
        "invocationId": inv_id,
        "invocationContextSha256": "",
        "subjectHead": head,
        "subjectTree": tree,
        "kind": kind,
        "admitted": ok,
        "reasons": reasons,
        "closureCount": len(staged),
        "classifications": {"serialized": "HISTORICAL_INTEGRITY_ONLY"},
        "comparatorDispatches": verdict["comparatorDispatches"],
        "verdict": verdict,
    }
    context = {
        "schema": M.SCHEMA_CONTEXT,
        "actId": M.ACT_ID,
        "invocationId": inv_id,
        "kind": kind,
        "scratchRoot": scratch,
        "closure": staged,
        "steps": steps,
        "artefacts": artefacts,
        "comparatorArgv": comparator_argv,
        "subjectHead": head,
        "subjectTree": tree,
        "classification": "HISTORICAL_INTEGRITY_ONLY",
        "qualifying": False,
    }
    ctx_p = os.path.join(outdir, "%s-context.json" % kind)
    rec_p = os.path.join(outdir, "%s-receipt.json" % kind)
    with open(ctx_p, "w", encoding="utf-8") as fh:
        json.dump(context, fh, indent=2, sort_keys=True)
    receipt["invocationContextSha256"] = A.sha256_file(ctx_p)
    with open(rec_p, "w", encoding="utf-8") as fh:
        json.dump(receipt, fh, indent=2, sort_keys=True)

    summary = {
        "invocationId": inv_id,
        "kind": kind,
        "subjectHead": head,
        "subjectTree": tree,
        "moduleObservation": module_observation(),
        "admitted": ok,
        "reasons": reasons,
        "closureCount": len(staged),
        "steps": [(s["name"], s["exit"]) for s in steps],
        "comparatorDispatches": verdict["comparatorDispatches"],
        "qualifyingGreen": verdict.get("qualifyingGreen", False),
        "strictSerialization": M.strict_documents(rec_p, ctx_p),
        "contextSha256": receipt["invocationContextSha256"],
        "receiptSha256": A.sha256_file(rec_p),
    }
    with open(os.path.join(outdir, "%s-summary.json" % kind), "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2, sort_keys=True)
    print("OPD01C9C2C19_W3A_RUN|" + json.dumps(summary, sort_keys=True))
    return 0 if verdict.get("qualifyingGreen") else 1


if __name__ == "__main__":
    sys.exit(main())
