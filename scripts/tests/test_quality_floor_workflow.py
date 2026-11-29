"""
Unit tests for .github/workflows/quality-floor.yml

Enforces the GHA13 contract: the workflow file is itself a
checked-in artifact whose textual invariants are part of CI parity,
not just YAML prose. These tests run as stdlib unittest only, so
they have no third-party dependency and match the validator test
convention.

Contracts checked:

  GHA13.a  The "Verify baseline artifact consulted" step in the
           coverage-ratchet job MUST carry an explicit
             working-directory: ${{ github.workspace }}
           override, because the job-level defaults.run.working-directory
           is "apps/vscode" which would resolve the relative path
           to the wrong place.

  GHA13.b  No workflow under .github/workflows/ may invoke
             python3 -m pytest
           (or any other pytest invocation). The ubuntu-latest
           runner image does not guarantee pytest as part of its
           environment, and the project policy is dependency-free
           scripts.

  GHA13.c  The board-validator job MUST run validator unit tests
           via stdlib unittest (python3 -m unittest discover),
           NOT via pytest.

  GHA13.d  The quality-floor workflow MUST declare
             permissions: contents: read
           at workflow level (GHA09 read-only contract).

  GHA13.e  The quality-floor workflow MUST trigger on
             pull_request: branches: main
           AND
             push: branches: main
           (GHA08 expected triggers).

  GHA14    (CORRECTION02): The coverage-ratchet job MUST run
             `bun run protos`
           before `bun run test:coverage:ratchet`. The proto files
           at apps/vscode/src/shared/proto/ and
           apps/vscode/src/generated/ are gitignored (root
           .gitignore lines 41-42); a fresh CI checkout therefore
           has no generated protos, and any source file that
           imports `@/shared/proto/...` (e.g. resolveModelInfo.ts)
           fails at vitest load time with ERR_MODULE_NOT_FOUND.
           This was the cause of the first exact-head RED at
           GitHub Actions run 32387118587 (conclusion=failure).
           Contract: `bun run protos` must appear in source order
           BEFORE `bun run test:coverage:ratchet`, and inside a
           `run:` block (not just a comment).

These are textual inspections of the workflow file. They do not
parse YAML (stdlib has no YAML parser; PyYAML is intentionally
not depended on for the same reason that pytest is not depended
on). For the contracts checked here, a textual scan is sufficient
and is more robust to YAML structural changes than a full parse.
"""
from __future__ import annotations
import re
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPTS = HERE.parent
REPO_ROOT = SCRIPTS.parent
QUALITY_FLOOR = REPO_ROOT / ".github" / "workflows" / "quality-floor.yml"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


class TestQualityFloorGHA13Contracts(unittest.TestCase):
    """The workflow file's textual contracts must hold."""

    def setUp(self):
        # P2 hardening: previously this setUp used skipTest() if the
        # workflow file was absent, which is fail-open behavior for
        # the standalone verifier. If someone deletes
        # quality-floor.yml (or it is renamed), the GHA13 contract
        # guard must FAIL HARD rather than silently skip — that is
        # the whole point of having a CI contract guard at all.
        # The reviewer flagged this as a P2; addressed here before
        # publication per the explicit C1: GO direction.
        self.assertTrue(
            QUALITY_FLOOR.exists(),
            f"GHA13 contract guard FAIL: quality-floor.yml must exist "
            f"at {QUALITY_FLOOR}. If this file was renamed or moved, "
            f"the contract guard's path constant must be updated in "
            f"lockstep, not skipped.",
        )
        self.text = _read(QUALITY_FLOOR)

    def test_baseline_check_step_overrides_working_directory(self):
        # GHA13.a: the baseline verification step MUST have its own
        # working-directory: ${{ github.workspace }} override.
        #
        # YAML step structure: the body of a step is bounded by the
        # step's "- name:" indent level. We capture lines whose indent
        # is strictly deeper than the step's indent, then stop at the
        # first line that returns to (or goes shallower than) the
        # step's indent.
        text = self.text

        # Find the step's "- name:" line and its indent.
        name_match = re.search(
            r"^(?P<indent>[ \t]*)- name: Verify baseline artifact consulted[^\n]*$",
            text,
            re.MULTILINE,
        )
        self.assertIsNotNone(
            name_match,
            "Verify baseline artifact consulted step not found in workflow",
        )
        step_indent = name_match.group("indent")
        # Walk forward from the end of the name line, collecting body
        # lines whose indent is strictly deeper than step_indent.
        lines = text.splitlines(keepends=False)
        name_line_idx = text[: name_match.end()].count("\n")  # 0-based index
        body_lines: list[str] = []
        for line in lines[name_line_idx + 1 :]:
            if line.strip() == "":
                # Blank line: include only if we have NOT yet seen any
                # body line. If we have, stop.
                if not body_lines:
                    continue
                # We have body content; a blank line is the end of the
                # step block.
                break
            # Indent of this line:
            stripped = line.lstrip(" \t")
            indent_len = len(line) - len(stripped)
            if indent_len <= len(step_indent):
                # Returned to step-or-shallower: step boundary.
                break
            body_lines.append(line)
        body = "\n".join(body_lines)
        self.assertIn(
            "working-directory: ${{ github.workspace }}",
            body,
            "GHA13.a: the baseline check step MUST override "
            "working-directory to github.workspace (job default is "
            "apps/vscode which would resolve the relative .factory "
            "path incorrectly). See reviewer's P1 finding. "
            f"Step body was:\n{body}",
        )

    def test_no_pytest_in_any_workflow(self):
        # GHA13.b: no workflow under .github/workflows may invoke
        # python3 -m pytest (or bare pytest). Pytest is not a
        # stable dependency of the GitHub Actions ubuntu-latest
        # runner image.
        offenders: list[str] = []
        for wf in (REPO_ROOT / ".github" / "workflows").glob("*.yml"):
            txt = _read(wf)
            for line_no, line in enumerate(txt.splitlines(), start=1):
                # Match python3 -m pytest; ignore comments.
                stripped = line.split("#", 1)[0]
                if re.search(r"\bpython3\s+-m\s+pytest\b", stripped):
                    offenders.append(
                        f"{wf.name}:{line_no}: {line.strip()}"
                    )
        self.assertEqual(
            offenders,
            [],
            f"GHA13.b: workflows must not invoke pytest "
            f"(runner image does not guarantee pytest). Found: "
            f"{offenders}",
        )

    def test_board_validator_uses_stdlib_unittest(self):
        # GHA13.c: the board-validator job's "Run board validator
        # unit tests" step MUST use python3 -m unittest, NOT pytest.
        text = self.text
        m = re.search(
            r"^[ \t]*board-validator:[^\n]*\n(?P<body>(?:[ \t]+[^\n]*\n|[ \t]*\n)*)",
            text,
            re.MULTILINE,
        )
        self.assertIsNotNone(m, "board-validator job not found")
        body = m.group("body")
        self.assertRegex(
            body,
            r"python3\s+-m\s+unittest",
            "GHA13.c: board-validator job MUST use stdlib unittest "
            "(python3 -m unittest discover) for unit tests, not pytest.",
        )

    def test_quality_floor_read_only_permissions(self):
        # GHA13.d: the quality-floor workflow MUST declare
        # permissions: contents: read at workflow level.
        text = self.text
        wf_perm = re.search(
            r"^permissions:\s*\n(?P<body>(?:[ \t]+[^\n]*\n)+)",
            text,
            re.MULTILINE,
        )
        self.assertIsNotNone(wf_perm, "workflow-level 'permissions:' block missing")
        wf_perm_body = wf_perm.group("body")
        self.assertIn(
            "contents: read",
            wf_perm_body,
            "GHA13.d: workflow-level permissions must include "
            "'contents: read' (GHA09 read-only contract).",
        )

    def test_quality_floor_expected_triggers(self):
        # GHA13.e: workflow MUST trigger on
        #   pull_request: branches: main
        # AND
        #   push: branches: main
        text = self.text
        # Use (?m) inline flag because unittest.assertRegex calls
        # re.search() without flags, so ^ would only match at start
        # of string without MULTILINE.
        self.assertRegex(
            text,
            r"(?m)^\s*pull_request:\s*$",
            "GHA13.e: workflow must declare pull_request trigger",
        )
        self.assertRegex(
            text,
            r"(?m)^\s*push:\s*$",
            "GHA13.e: workflow must declare push trigger",
        )
        pr_block = re.search(
            r"^\s*pull_request:\s*\n((?:\s+[^\n]*\n)+)",
            text,
            re.MULTILINE,
        )
        self.assertIsNotNone(pr_block)
        self.assertIn("main", pr_block.group(1))
        push_block = re.search(
            r"^\s*push:\s*\n((?:\s+[^\n]*\n)+)",
            text,
            re.MULTILINE,
        )
        self.assertIsNotNone(push_block)
        self.assertIn("main", push_block.group(1))

    def test_coverage_ratchet_generates_protos_before_ratchet(self):
        # GHA14: the coverage-ratchet job MUST run 'bun run protos'
        # before 'bun run test:coverage:ratchet'. The proto files at
        # apps/vscode/src/shared/proto/ and apps/vscode/src/generated/
        # are gitignored (root .gitignore lines 41-42), so a fresh CI
        # checkout has no generated protos; any source file that
        # imports `@/shared/proto/...` (e.g. resolveModelInfo.ts) then
        # fails at vitest load time with ERR_MODULE_NOT_FOUND. This
        # was the cause of the first exact-head RED at run 32387118587.
        #
        # The contract: the "Run coverage ratchet" step MUST be
        # preceded (in source order) by a step that runs `bun run protos`.
        text = self.text

        # Find the line index of "Run coverage ratchet" step name.
        ratchet_name_idx = text.find("- name: Run coverage ratchet")
        self.assertNotEqual(
            ratchet_name_idx,
            -1,
            "GHA14: 'Run coverage ratchet' step must exist in workflow",
        )

        # Find the most recent `bun run protos` occurrence BEFORE that line.
        prefix = text[:ratchet_name_idx]
        last_protos_idx = prefix.rfind("bun run protos")
        self.assertNotEqual(
            last_protos_idx,
            -1,
            "GHA14: a `bun run protos` step must appear BEFORE "
            "`bun run test:coverage:ratchet` in the coverage-ratchet "
            "job. Without it, fresh-checkout CI fails with "
            "ERR_MODULE_NOT_FOUND on `@/shared/proto/...` imports. "
            "See run 32387118587 for the live RED that caught this "
            "precondition.",
        )

        # The `bun run protos` reference MUST be inside a `run:` block
        # within a step (not just a comment), so it actually executes.
        # We verify by finding the nearest preceding `run:` line and
        # confirming the protos reference is after it.
        run_idx = prefix.rfind("run:")
        self.assertNotEqual(
            run_idx,
            -1,
            "GHA14: 'bun run protos' must be inside a `run:` block",
        )
        self.assertLess(
            run_idx,
            last_protos_idx,
            "GHA14: 'bun run protos' must follow a `run:` line in the "
            "same step block (must be an executable step, not just a "
            "comment).",
        )

    def test_protos_step_inherits_apps_vscode_working_directory(self):
        # GHA15: the 'Generate protobuf sources' step MUST NOT carry
        # a working-directory override. The job-level default is
        # 'apps/vscode', and the `protos` script is defined in
        # apps/vscode/package.json (not root package.json). Adding a
        # working-directory override (e.g. ${{ github.workspace }})
        # would shift script lookup to the wrong package.json and
        # produce 'Script not found "protos"'.
        #
        # This was the cause of the second exact-head RED at run
        # 32388150403 (CORRECTION02's working-directory override was
        # the regression; it had to be removed).
        #
        # The contract: between the step name 'Generate protobuf
        # sources' and the next `- name:` line, there must be NO
        # working-directory key.
        text = self.text
        lines = text.splitlines(keepends=False)

        # Find the 0-based line index of the step's "- name:" line.
        name_line_idx = None
        for i, line in enumerate(lines):
            if line.lstrip().startswith("- name: Generate protobuf sources"):
                name_line_idx = i
                break
        self.assertIsNotNone(
            name_line_idx,
            "GHA15: 'Generate protobuf sources' step must exist in workflow",
        )

        # Determine the indent of the step's "- name:" line.
        name_line = lines[name_line_idx]
        stripped = name_line.lstrip(" \t")
        step_indent = name_line[: len(name_line) - len(stripped)]

        # Walk forward from the end of the name line, collecting body
        # lines whose indent is strictly deeper than step_indent.
        body_lines: list[str] = []
        for line in lines[name_line_idx + 1 :]:
            if line.strip() == "":
                if not body_lines:
                    continue
                break
            stripped = line.lstrip(" \t")
            indent_len = len(line) - len(stripped)
            if indent_len <= len(step_indent):
                break
            body_lines.append(line)
        body = "\n".join(body_lines)
        self.assertNotIn(
            "working-directory:",
            body,
            "GHA15: 'Generate protobuf sources' step MUST NOT carry a "
            "working-directory override. The job default is "
            "'apps/vscode', and the `protos` script is only in "
            "apps/vscode/package.json. Adding an override would make "
            "`bun run protos` look in the wrong package.json and fail "
            "with 'Script not found'. See run 32388150403 for the live "
            "RED that caught this regression.",
        )




class TestQualityFloorFWLAuthorityContracts(unittest.TestCase):
    """
    W7D (ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01) — the ledger-authority
    job's textual contracts must hold.

    These contracts guard the REPLACEMENT quality-floor gates:

      FWL-W7D.a  The `ledger-authority` job MUST exist and MUST run the
                 five replacement gates: the safe bootstrap, the native
                 ledger validation, the generated-projection drift check,
                 the frozen historical source integrity check and the
                 authority declaration consistency check.

      FWL-W7D.b  The qualified `leamas` executable MUST be provisioned from
                 PINNED SOURCE by factory/scripts/fwl/provision-leamas.sh.
                 The workflow MUST NOT download an unpinned "latest" binary.

      FWL-W7D.c  The provisioning pin MUST live in
                 factory/scripts/fwl/leamas-provision.lock and MUST name a
                 full 40-character commit, and the provisioning script MUST
                 verify the built executable's own reported commit.

      FWL-W7D.d  The retired mutable-board obligation MUST be REPLACED, not
                 silently dropped: the board-validator job MUST remain (the
                 validator and its unit tests are preserved), and the
                 replacement ledger-authority job MUST be present.

      FWL-W7D.f  No workflow may invoke `leamas ledger init`, which is
                 destructive against a populated ledger.
    """

    def setUp(self):
        self.assertTrue(
            QUALITY_FLOOR.exists(),
            f"FWL-W7D contract guard FAIL: quality-floor.yml must exist "
            f"at {QUALITY_FLOOR}.",
        )
        self.text = _read(QUALITY_FLOOR)
        self.job = self._job_body("ledger-authority")

    def _job_body(self, job_name: str) -> str:
        """The body of a named job, bounded by the NEXT sibling job key.

        The body of a job is every following line that is INDENTED DEEPER than
        the job key. A sibling job key sits at the same indent, so it bounds
        the body. The previous implementation matched "indented or blank" lines
        greedily and therefore swallowed the following job — which made every
        "this job does NOT contain X" assertion vacuously true or false
        depending on the job's position in the file.
        """
        lines = self.text.splitlines()
        start = None
        job_indent = ""
        for index, line in enumerate(lines):
            stripped = line.lstrip(" \t")
            if stripped.rstrip() == f"{job_name}:":
                start = index
                job_indent = line[: len(line) - len(stripped)]
                break
        self.assertIsNotNone(start, f"job {job_name!r} not found in the workflow")

        body: list[str] = []
        for line in lines[start + 1 :]:
            if line.strip() == "":
                body.append(line)
                continue
            current_indent = line[: len(line) - len(line.lstrip(" \t"))]
            if len(current_indent) <= len(job_indent):
                break
            body.append(line)
        return "\n".join(body) + "\n"

    @staticmethod
    def _executable_text(body: str) -> str:
        """The job body with YAML COMMENTS removed.

        An executable-content contract must be decided by what the job RUNS,
        not by what its comments mention. A comment that names a command the
        job deliberately does NOT run must not read as an invocation.
        """
        lines: list[str] = []
        for line in body.splitlines():
            content = line.split("#", 1)[0]
            if content.strip() == "" and line.strip().startswith("#"):
                continue
            lines.append(content)
        return "\n".join(lines)

    def test_ledger_authority_job_exists(self):
        self.assertIn(
            "ledger-authority:",
            self.text,
            "FWL-W7D.a: the quality-floor workflow MUST contain a "
            "'ledger-authority' job that runs the replacement gates.",
        )

    def test_all_five_replacement_gates_are_run(self):
        required = [
            ("factory/scripts/fwl/ledger-bootstrap.sh", "safe bootstrap"),
            ("leamas ledger validate", "native ledger validation"),
            (
                "factory/scripts/fwl/ledger-render-board.sh --check",
                "generated-projection drift check",
            ),
            (
                "scripts/check-fwl-historical-integrity.py",
                "frozen historical source integrity",
            ),
            (
                "scripts/check-fwl-authority-consistency.py",
                "authority declaration consistency",
            ),
        ]
        for needle, label in required:
            self.assertIn(
                needle,
                self.job,
                f"FWL-W7D.a: the ledger-authority job MUST run the "
                f"{label} gate ({needle}).",
            )


    def test_provisioning_pin_is_a_full_commit_and_verified(self):
        lock = REPO_ROOT / "factory" / "scripts" / "fwl" / "leamas-provision.lock"
        self.assertTrue(
            lock.exists(),
            f"FWL-W7D.c: the provisioning pin must exist at {lock}.",
        )
        lock_text = _read(lock)
        m = re.search(
            r'^LEAMAS_SOURCE_COMMIT="(?P<commit>[0-9a-f]{40})"$',
            lock_text,
            re.MULTILINE,
        )
        self.assertIsNotNone(
            m,
            "FWL-W7D.c: leamas-provision.lock MUST pin a full 40-character "
            "source commit.",
        )
        script = (
            REPO_ROOT / "factory" / "scripts" / "fwl" / "provision-leamas.sh"
        )
        self.assertTrue(script.exists(), f"FWL-W7D.c: {script} must exist.")
        script_text = _read(script)
        self.assertIn(
            "LEAMAS_EXPECTED_COMMIT",
            script_text,
            "FWL-W7D.c: the provisioning script MUST verify the built "
            "executable's own reported commit against the pin.",
        )
        self.assertIn(
            "LEAMAS_SOURCE_COMMIT",
            script_text,
            "FWL-W7D.c: the provisioning script MUST read the pin.",
        )

    def test_retired_mutable_board_obligation_is_replaced_not_dropped(self):
        # The board-validator job and its unit tests must remain: only the
        # forward-looking mutable-board OBLIGATION is retired, the validator
        # itself is preserved.
        #
        # D2 (CORRECTION): the obsolete legacy board validation COMMAND is no
        # longer executed (see
        # test_obsolete_legacy_board_validation_is_replaced_not_executed);
        # what must remain here is the job, the validator's unit tests and the
        # ledger-authority replacement.
        board_job = self._job_body("board-validator")
        self.assertIn(
            "test_check_epic_board_markdown.py",
            board_job,
            "FWL-W7D.d: the board validator's unit tests MUST remain.",
        )
        self.assertIn(
            "ledger-authority:",
            self.text,
            "FWL-W7D.d: the retired mutable-board obligation MUST be "
            "REPLACED by the ledger-authority job.",
        )

    def test_no_destructive_ledger_init_in_any_workflow(self):
        offenders: list[str] = []
        for wf in (REPO_ROOT / ".github" / "workflows").glob("*.yml"):
            txt = _read(wf)
            for line_no, line in enumerate(txt.splitlines(), start=1):
                stripped = line.split("#", 1)[0]
                if re.search(r"\bleamas\s+ledger\s+init\b", stripped):
                    offenders.append(f"{wf.name}:{line_no}: {line.strip()}")
        self.assertEqual(
            offenders,
            [],
            "FWL-W7D.f: no workflow may invoke `leamas ledger init`; it is "
            f"destructive against a populated ledger. Found: {offenders}",
        )

    def test_workflow_permissions_remain_read_only(self):
        self.assertIn(
            "contents: read",
            self.text,
            "FWL-W7D.e: the workflow-level read-only permissions contract "
            "must remain in force for the added job.",
        )


    # D2 (CORRECTION): the two provisioning tests below were previously
    # written AFTER the module-level `if __name__ == "__main__":` block. At
    # that indentation level they were neither class members nor module-level
    # test functions, so unittest NEVER discovered them and the provisioning
    # contracts were silently unenforced. They now live INSIDE the test
    # class, and the duplicated entry point is removed.

    def test_executable_is_provisioned_from_pinned_source(self):
        self.assertIn(
            "factory/scripts/fwl/provision-leamas.sh",
            self.job,
            "FWL-W7D.b: the ledger-authority job MUST provision the "
            "qualified leamas executable from pinned source.",
        )

    def test_no_unpinned_leamas_download(self):
        # A reference to a "latest" download URL is forbidden: the
        # executable must be built from the pinned source commit.
        forbidden = [
            "releases/latest",
            "releases/download/latest",
            "/latest/download",
            "latest/download/leamas",
        ]
        for wf in (REPO_ROOT / ".github" / "workflows").glob("*.yml"):
            txt = _read(wf)
            for needle in forbidden:
                self.assertNotIn(
                    needle,
                    txt,
                    f"FWL-W7D.b: {wf.name} references an unpinned leamas "
                    f"download ({needle}). The executable must be built from "
                    f"the pinned source commit.",
                )

    # --- D2 (CORRECTION) contracts -------------------------------------

    def test_ledger_authority_job_fetches_the_frozen_historical_commit(self):
        # Gate 4 derives the expected inventory from the frozen Git tree.
        # The default shallow checkout does not contain that commit.
        self.assertIn(
            "fetch-depth: 0",
            self.job,
            "D2: the ledger-authority job MUST check out with fetch-depth: 0 "
            "so the frozen historical source commit is available.",
        )
        self.assertIn(
            "git cat-file -e",
            self.job,
            "D2: the ledger-authority job MUST verify that the frozen "
            "historical source commit is present before running the gates.",
        )
        self.assertIn(
            "historical_source_head",
            self.job,
            "D2: the ledger-authority job MUST read the frozen historical "
            "source head from the install receipt.",
        )

    def test_obsolete_legacy_board_validation_is_replaced_not_executed(self):
        # The legacy board is a FROZEN HISTORICAL RECORD. The obsolete
        # forward-looking markdown gate must NOT be executed; its replacement
        # is the ledger-native historical integrity check. The validator
        # IMPLEMENTATION and its unit tests are preserved.
        board_job = self._job_body("board-validator")
        self.assertNotIn(
            "python3 scripts/check-epic-board-markdown.py",
            board_job,
            "D2: the obsolete legacy board validation command MUST NOT be "
            "executed; the legacy board is frozen historical record.",
        )
        validator = REPO_ROOT / "scripts" / "check-epic-board-markdown.py"
        self.assertTrue(
            validator.exists(),
            f"D2: the legacy validator implementation MUST be preserved at {validator}.",
        )
        self.assertIn(
            "test_check_epic_board_markdown.py",
            board_job,
            "D2: the legacy validator's unit tests MUST still be executed.",
        )

    def test_ledger_dependent_recoverability_gate_is_not_duplicated(self):
        # D1: the historical recoverability gate is LEDGER-DEPENDENT — it
        # invokes the native `leamas ledger validate` — so it may only be
        # executed in the job that provisions the qualified executable from
        # pinned source. The board-validator job does NOT provision it, so it
        # MUST NOT execute the gate: the invocation there was a duplicate that
        # would fail closed for the wrong reason (no qualified executable).
        #
        # The validator's UNIT TESTS are retained in the board-validator job:
        # they execute the ACTUAL gate against DISPOSABLE repositories with
        # their own stub executable, so the job boundary stays independent of
        # a developer-installed Leamas executable.
        board_job = self._job_body("board-validator")
        board_runs = self._executable_text(board_job)
        self.assertNotIn(
            "python3 scripts/check-fwl-historical-integrity.py",
            board_runs,
            "D1: the ledger-dependent historical recoverability gate MUST NOT be "
            "executed in the board-validator job. It is a ledger-dependent gate "
            "and the board-validator job does not provision the qualified "
            "executable. Its single authoritative execution belongs to the "
            "ledger-authority job.",
        )
        self.assertIn(
            "test_check_fwl_historical_integrity.py",
            board_runs,
            "D1: the historical recoverability validator's unit tests MUST be "
            "retained in the board-validator job. They qualify the validator "
            "against disposable repositories with their own stub executable.",
        )

        ledger_job = self._job_body("ledger-authority")
        ledger_runs = self._executable_text(ledger_job)
        self.assertIn(
            "python3 scripts/check-fwl-historical-integrity.py",
            ledger_runs,
            "D1: the ledger-dependent historical recoverability gate MUST be "
            "executed in the ledger-authority job, which provisions the pinned "
            "Leamas executable from pinned source.",
        )
        self.assertIn(
            "factory/scripts/fwl/provision-leamas.sh",
            ledger_runs,
            "D1: the ledger-authority job MUST provision the qualified "
            "executable from pinned source before executing the "
            "ledger-dependent gate.",
        )

    def test_authority_mode_round_trip_tests_are_executed(self):
        # D2: the bidirectional authority-mode switch is qualified by its own
        # executable unit tests. They MUST run in CI, and they MUST run in the
        # leamas-independent job, because they require no qualified executable.
        board_runs = self._executable_text(self._job_body("board-validator"))
        self.assertIn(
            "test_authority_mode.py",
            board_runs,
            "D2: the authority mode round-trip unit tests MUST be executed in "
            "CI. They assert that a suspend/resume round trip restores every "
            "declaration surface byte-exactly, including the instruction BODY.",
        )
        tests = REPO_ROOT / "scripts" / "tests" / "test_authority_mode.py"
        self.assertTrue(
            tests.exists(),
            f"D2: the authority mode round-trip unit tests MUST exist at {tests}.",
        )

    def test_board_validator_job_does_not_depend_on_leamas(self):
        # D1: the board-validator job boundary must be INDEPENDENT of a
        # developer-installed Leamas executable. It neither provisions nor
        # invokes the qualified executable; the ledger-dependent gate lives in
        # the properly provisioned ledger-authority job.
        board_runs = self._executable_text(self._job_body("board-validator"))
        for forbidden in ("leamas ledger validate", "provision-leamas.sh"):
            self.assertNotIn(
                forbidden,
                board_runs,
                f"D1: the board-validator job MUST NOT depend on the qualified "
                f"Leamas executable ({forbidden}). It must not inherit a "
                f"developer-installed executable and it must not duplicate the "
                f"ledger-authority job's provisioning.",
            )

    def test_historical_integrity_validator_has_its_own_unit_tests(self):
        tests = REPO_ROOT / "scripts" / "tests" / "test_check_fwl_historical_integrity.py"
        self.assertTrue(
            tests.exists(),
            "D1/D2: the ledger-native historical integrity check MUST have "
            f"unit tests at {tests}.",
        )


if __name__ == "__main__":
    unittest.main()
