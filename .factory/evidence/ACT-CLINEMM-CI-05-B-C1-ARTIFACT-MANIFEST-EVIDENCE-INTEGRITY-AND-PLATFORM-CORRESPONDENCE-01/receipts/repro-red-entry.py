#!/usr/bin/env python3
"""ACT-CLINEMM-CI-05-B-C1 — R1 RED witness against the ENTRY source a3de37120.

Loads the ENTRY extract of scripts/vsix_artifact.py + scripts/tests/
test_vsix_artifact.py (git show a3de37120:...) — NOT the corrected source —
and exercises the REAL production verify_artifact/build_manifest_document seam
with a minimal structurally-valid fixture VSIX.

SYNTHETIC_REAL: fixture bytes are synthetic; the verifier code is the real
production code at ENTRY. NOT a hosted run.
"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

ENTRY = Path("/tmp/ci05bc1-red/entry")
SCRIPTS = ENTRY / "scripts"
sys.path.insert(0, str(SCRIPTS))
sys.path.insert(0, str(SCRIPTS / "tests"))

import vsix_artifact as va  # noqa: E402
import test_vsix_artifact as fixture_lib  # noqa: E402

verdicts = {}


def note(line=""):
    print(line)


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    fixture = fixture_lib._make_repo(root)
    members = fixture_lib._members(fixture)

    def verify_in(name, executed_checks=None, **overrides):
        staging = root / name
        staging.mkdir()
        vsix = staging / fixture_lib._artifact_name(fixture["head"])
        fixture_lib._write_vsix(vsix, members)
        kwargs = fixture_lib._verify_kwargs(fixture)
        kwargs.update(overrides)
        result = va.verify_artifact(
            vsix_path=vsix,
            staging_dir=staging,
            executed_checks=executed_checks,
            **kwargs,
        )
        return json.loads(Path(result["manifest"]).read_text(encoding="utf-8"))

    # R1e — empty execution record becomes a full positive claim
    m_empty = verify_in("empty", executed_checks=[])
    executed = m_empty["qualificationScope"]["executed"]
    verdicts["R1e_empty_record_becomes_full_positive_claim"] = executed == list(
        va.DEFAULT_EXECUTED_CHECKS
    )
    note("R1e executed_checks=[] -> manifest executed (%d):" % len(executed))
    for entry in executed:
        note("    " + entry)

    # R1a — the CLI never passes executed_checks, so the default is always used
    source = (SCRIPTS / "vsix_artifact.py").read_text(encoding="utf-8")
    cmd_verify = source.split("def _cmd_verify(args) -> int:", 1)[1].split(
        "\ndef ", 1
    )[0]
    verdicts["R1a_cli_verify_never_passes_executed_checks"] = (
        "executed_checks" not in cmd_verify
    )
    verdicts["R1a_default_claims_native_check"] = (
        "bundled better-sqlite3 native binary presence"
        in list(va.DEFAULT_EXECUTED_CHECKS)
    )
    note()
    note("R1a _cmd_verify passes executed_checks: %s"
         % ("executed_checks" in cmd_verify))
    note("R1a default checklist entry: %r"
         % [e for e in va.DEFAULT_EXECUTED_CHECKS if "better-sqlite3" in e])

    # R1c — Elm kernel build and VTK formal qualification conflated
    not_executed = m_empty["qualificationScope"]["notExecuted"]
    elm = [e for e in not_executed if e.startswith("Elm kernel build")]
    verdicts["R1c_elm_kernel_build_and_vtk_conflated"] = bool(elm) and (
        "VTK formal qualification" in elm[0]
    )
    note()
    note("R1c notExecuted Elm entry: %r" % elm)

    # R1d — hosted context label vs hardcoded hostedWitness NOT_EXECUTED
    m_hosted = verify_in(
        "hosted",
        local_witness=False,
        run_id="00000000000",
        run_attempt="1",
        runner_os="Linux",
        runner_arch="X64",
    )
    context = m_hosted["workflow"]["context"]
    hosted = m_hosted["qualificationScope"]["hostedWitness"]
    verdicts["R1d_hosted_context_contradicts_unconditional_hostedWitness"] = (
        context == "HOSTED_GITHUB_ACTIONS" and hosted == "NOT_EXECUTED"
    )
    note()
    note("R1d SYNTHETIC hosted context: workflow.context=%r hostedWitness=%r"
         % (context, hosted))

    note()
    note("VERDICTS=" + json.dumps(verdicts, indent=2))
    print("RED_ALL_REPRODUCED=" + str(all(verdicts.values())))
