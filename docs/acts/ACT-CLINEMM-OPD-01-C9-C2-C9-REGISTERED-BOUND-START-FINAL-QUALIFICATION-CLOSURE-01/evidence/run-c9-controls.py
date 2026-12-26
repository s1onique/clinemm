#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C9 — bounded COMPARATOR CONTROL runner.

Starts from the ACTUAL strict GREEN baseline artefacts (expected.raw from the
freshly compiled C9 oracle, observed.raw from the real C9 witness), applies ONE
bounded defect per control to an isolated scratch copy of the OBSERVED
artefact, and requires the strict comparator to REJECT it at the intended
discriminator. The valid baseline itself must be ACCEPTED. No evidence byte is
mutated in place; every control artefact lives in an outside-repo scratch dir.
"""
import hashlib
import json
import os
import subprocess
import tempfile

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../.."))
EVID = os.path.dirname(os.path.abspath(__file__))
CMP = os.path.join(REPO, "tools/formal-verification/verification/opd01c9c2c9.correspondence-comparator.ts")
BUN = "/opt/homebrew/bin/bun"
EXPECTED = os.path.join(EVID, "expected.raw")
OBSERVED = os.path.join(EVID, "observed.raw")
LOG = os.path.join(EVID, "controls.log")

baseline = open(OBSERVED, encoding="utf-8").read()
expected = open(EXPECTED, encoding="utf-8").read()
scratch = tempfile.mkdtemp(prefix="opd01c9c2c9-controls.", dir="/tmp")

log_lines = []
failures = []


def run_comparator(path):
    proc = subprocess.run([BUN, CMP, EXPECTED, path], capture_output=True, text=True)
    return proc.returncode, proc.stdout


def sha256_text(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise SystemExit("control transform did not match exactly once: %r (%d)" % (old, text.count(old)))
    return text.replace(old, new)


def record(name, intended, exit_code, stdout, expect_exit, needle):
    ok = exit_code == expect_exit and (needle is None or needle in stdout)
    status = "CONTROL_OK" if ok else "CONTROL_FAILED"
    try:
        summary = json.loads(stdout)
        got_status = summary.get("status")
        got_problems = len(summary.get("problems", []))
        got_mismatches = summary.get("mismatches")
    except Exception:
        got_status, got_problems, got_mismatches = "<unparsed>", -1, -1
    log_lines.append(
        "\n".join(
            [
                "=== %s" % name,
                "intended_discriminator=%s" % intended,
                "expected_exit=%s actual_exit=%s comparator_status=%s problems=%s mismatches=%s"
                % (expect_exit, exit_code, got_status, got_problems, got_mismatches),
                "needle=%r present=%s" % (needle, (needle in stdout) if needle else "n/a"),
                "result=%s" % status,
            ]
        )
    )
    if not ok:
        failures.append("%s: exit=%s" % (name, exit_code))


def control(name, intended, transform, expect_exit, needle):
    mutated = transform(baseline)
    path = os.path.join(scratch, "%s.observed.raw" % name)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(mutated)
    exit_code, stdout = run_comparator(path)
    log_lines.append("mutated_observed_sha256=%s" % sha256_text(mutated))
    record(name, intended, exit_code, stdout, expect_exit, needle)


# --- VALID BASELINE MUST BE ACCEPTED ---------------------------------------
exit_code, stdout = run_comparator(OBSERVED)
record("C00_valid_strict_green_baseline", "the untouched strict GREEN baseline is accepted", exit_code, stdout, 0, '"status": "GREEN"')
# --- SEMANTIC DEFECTS (wrong value at the intended discriminator) ----------
POS2 = "opd01c9c2c9:C9_POS_02_BOUND_ROW00_PRE_APPROVAL|status=SNAPSHOT|"
# the UNIQUE tail of the C9_POS_02 row (approvalSlot=0 only occurs there)
POS2_TAIL = "|registered=true|listenersTotal=2|authorityListeners=1|emitted=1|fanoutInvocations=2|authorityDeliveries=1|approvalSlot=0|approvalWriters=0|executor=0"
POS3 = "opd01c9c2c9:C9_POS_03_APPROVAL_MINTED_AFTER_RELEASE|status=SNAPSHOT|"
POS1 = "opd01c9c2c9:C9_POS_01_ACTIVATED_STREAMING|status=SNAPSHOT|"
POS0 = "opd01c9c2c9:C9_POS_00_PRE_ACTIVATION|status=SNAPSHOT|"
NC0 = "opd01c9c2c9:C9_NC_00_PRE_ACTIVATION|status=SNAPSHOT|"
NC1 = "opd01c9c2c9:C9_NC_01_ACTIVATED_STREAMING|status=SNAPSHOT|"
NC2 = "opd01c9c2c9:C9_NC_02_EMITTED_NO_DELIVERY|status=SNAPSHOT|"

control(
    "C01_wrong_owner_occurrence",
    "row C9_POS_02 ownerOcc must be the accepted occurrence 11",
    lambda t: replace_once(t, POS2 + "ownerBound=true|ownerOcc=11", POS2 + "ownerBound=true|ownerOcc=0"),
    1,
    '"field": "ownerOcc"',
)
control(
    "C02_wrong_generation",
    "row C9_POS_03 generation must be conserved at 2",
    lambda t: replace_once(
        t,
        POS3 + "ownerBound=true|ownerOcc=11|pending=false|gen=2",
        POS3 + "ownerBound=true|ownerOcc=11|pending=false|gen=3",
    ),
    1,
    '"field": "gen"',
)
control(
    "C03_wrong_authority_delivery",
    "row C9_POS_02 authority deliveries must be 1 (role-specific), not the fan-out",
    lambda t: replace_once(t, POS2_TAIL, POS2_TAIL.replace("authorityDeliveries=1", "authorityDeliveries=2")),
    1,
    '"field": "authorityDeliveries"',
)
control(
    "C04_wrong_authority_role_listener",
    "row C9_POS_01 authority-role listener count must be 0 before any delivery",
    lambda t: replace_once(
        t,
        POS1 + "ownerBound=false|ownerOcc=0|pending=true|gen=1|dispOcc=0|phase=streaming|writer=task-start-init-task|normWrites=2|wlog=controller-epoch-transition-reseed,task-start-init-task|registered=true|listenersTotal=2|authorityListeners=0",
        POS1 + "ownerBound=false|ownerOcc=0|pending=true|gen=1|dispOcc=0|phase=streaming|writer=task-start-init-task|normWrites=2|wlog=controller-epoch-transition-reseed,task-start-init-task|registered=true|listenersTotal=2|authorityListeners=1",
    ),
    1,
    '"field": "authorityListeners"',
)
control(
    "C05_wrong_writer",
    "row C9_POS_03 last committed writer must be the legacy alias",
    lambda t: replace_once(
        t,
        POS3 + "ownerBound=true|ownerOcc=11|pending=false|gen=2|dispOcc=0|phase=awaiting_approval|writer=unknown-legacy-writer",
        POS3 + "ownerBound=true|ownerOcc=11|pending=false|gen=2|dispOcc=0|phase=awaiting_approval|writer=interaction-handle-tool-approval",
    ),
    1,
    '"field": "writer"',
)
control(
    "C06_approval_before_bound_start",
    "row C9_POS_02 (pre-approval) must have NO live approval slot",
    lambda t: replace_once(t, POS2_TAIL, POS2_TAIL.replace("approvalSlot=0", "approvalSlot=1001")),
    1,
    '"field": "approvalSlot"',
)

NC0_LINE = NC0 + "ownerBound=false|ownerOcc=0|pending=false|gen=0|dispOcc=0|phase=idle|writer=unknown-legacy-writer|normWrites=0|wlog=|registered=false|listenersTotal=0|authorityListeners=0|emitted=0|fanoutInvocations=0|authorityDeliveries=0|approvalSlot=0|approvalWriters=0|executor=0"
NC1_LINE = NC1 + "ownerBound=false|ownerOcc=0|pending=true|gen=1|dispOcc=0|phase=streaming|writer=task-start-init-task|normWrites=2|wlog=controller-epoch-transition-reseed,task-start-init-task|registered=false|listenersTotal=0|authorityListeners=0|emitted=0|fanoutInvocations=0|authorityDeliveries=0|approvalSlot=0|approvalWriters=0|executor=0"
NC2_LINE = NC2 + "ownerBound=false|ownerOcc=0|pending=true|gen=1|dispOcc=0|phase=streaming|writer=task-start-init-task|normWrites=2|wlog=controller-epoch-transition-reseed,task-start-init-task|registered=false|listenersTotal=0|authorityListeners=0|emitted=1|fanoutInvocations=0|authorityDeliveries=0|approvalSlot=0|approvalWriters=0|executor=0"
POS0_LINE_PREFIX = POS0 + "ownerBound=false|ownerOcc=0|pending=false|gen=0|"

# --- STRUCTURAL DEFECTS ---------------------------------------------------
control(
    "C07_duplicate_row",
    "a duplicate row id must be rejected before insertion",
    lambda t: replace_once(t, NC0_LINE, NC0_LINE + "\n" + NC0_LINE),
    1,
    'duplicate row id \\"C9_NC_00_PRE_ACTIVATION\\"',
)
control(
    "C08_duplicate_field_key",
    "a duplicate field key inside a row must be rejected",
    lambda t: replace_once(t, POS0_LINE_PREFIX, POS0_LINE_PREFIX + "gen=0|"),
    1,
    'duplicate field key \\"gen\\"',
)
control(
    "C09_missing_row",
    "a required roster row may never be skipped",
    lambda t: replace_once(t, NC2_LINE + "\n", ""),
    1,
    'missing required row \\"C9_NC_02_EMITTED_NO_DELIVERY\\"',
)
control(
    "C10_extra_row",
    "an undeclared extra row must be rejected",
    lambda t: replace_once(
        t,
        "opd01c9c2c9:C9_NC_03_APPROVAL_BOUNDARY_NOT_REACHED|status=NOT_REACHED\nOPD01C9C2C9_OBSERVED_ROWS_END",
        "opd01c9c2c9:C9_NC_03_APPROVAL_BOUNDARY_NOT_REACHED|status=NOT_REACHED\nopd01c9c2c9:C9_POS_99_EXTRA|status=NOT_REACHED\nOPD01C9C2C9_OBSERVED_ROWS_END",
    ),
    1,
    'extra row id \\"C9_POS_99_EXTRA\\"',
)
control(
    "C11_wrong_row_order",
    "the roster order is frozen; swapped rows must be rejected",
    lambda t: replace_once(t, NC1_LINE + "\n" + NC2_LINE, NC2_LINE + "\n" + NC1_LINE),
    1,
    "does not match the declared roster order",
)
control(
    "C12_wrong_type",
    "a non-bool value in a bool field must be rejected",
    lambda t: replace_once(t, POS0_LINE_PREFIX, POS0 + "ownerBound=false|ownerOcc=0|pending=0|gen=0|"),
    1,
    "is not a bool",
)
control(
    "C13_out_of_enum",
    "a phase outside the closed vocabulary must be rejected",
    lambda t: replace_once(
        t,
        NC1 + "ownerBound=false|ownerOcc=0|pending=true|gen=1|dispOcc=0|phase=streaming|",
        NC1 + "ownerBound=false|ownerOcc=0|pending=true|gen=1|dispOcc=0|phase=bogus|",
    ),
    1,
    "outside the closed vocabulary",
)
control(
    "C14_below_declared_floor",
    "a boundary whose claimed registration is zero must be rejected",
    lambda t: replace_once(t, POS2_TAIL, POS2_TAIL.replace("listenersTotal=2", "listenersTotal=0")),
    1,
    "below its declared floor",
)
control(
    "C15_malformed_row",
    "a row line without the declared prefix must be rejected",
    lambda t: replace_once(t, NC0, "C9_NC_00_PRE_ACTIVATION|status=SNAPSHOT|"),
    1,
    "malformed row line",
)


def stale_identity(text):
    out = []
    marker = "OPD01C9C2C9_RAW_OBSERVATIONS|"
    for line in text.split("\n"):
        if line.strip().startswith(marker):
            payload = json.loads(line.strip()[len(marker) :])
            if payload.get("trace") == "positive":
                payload["approvalRequestId"] = payload["runId"]
            out.append(marker + json.dumps(payload))
        else:
            out.append(line)
    return "\n".join(out)


control(
    "C16_stale_aliased_identity",
    "the minted approval identity must never alias the runtime occurrence",
    stale_identity,
    1,
    "the minted approval identity aliases the runtime occurrence",
)

with open(LOG, "w", encoding="utf-8") as handle:
    handle.write("\n".join(log_lines) + "\n")
print("scratch=%s" % scratch)
print("expected_sha256=%s" % sha256_text(expected))
print("observed_sha256=%s" % sha256_text(baseline))
print("controls_recorded=%d" % sum(1 for l in log_lines if l.startswith("=== ")))
print("failures=%d" % len(failures))
for failure in failures:
    print("FAILURE %s" % failure)
