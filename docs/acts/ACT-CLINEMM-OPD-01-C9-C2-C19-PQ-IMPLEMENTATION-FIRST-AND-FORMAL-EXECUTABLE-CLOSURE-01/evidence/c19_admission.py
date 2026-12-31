#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C19 — VERSIONED C19 Pq trusted-invocation ADAPTER.

Thin, versioned adapter over the FROZEN C14 trust anchor (through the FROZEN
C17 adapter). It adds ONLY the C19-specific roots, ordered step roster,
comparator path and artefact roots:

  * the SAME in-process trusted token: `A.TrustedInvocation` minted only by
    `A.mint_invocation` while a real execution is in flight;
  * the SAME real comparator dispatch boundary: `A.Dispatcher`;
  * the C15 STRICT serialized duplicate-identity-key refusal:
    `M.strict_documents` (which calls `S.strict_json_load`);
  * NO competing admission subsystem, NO mutation of the C14/C15/C17 evidence,
    NO production or formal-model edit.

QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True

C17_ACT_ID = ("ACT-CLINEMM-OPD-01-C9-C2-C17-P-MINUS-DENIED-OUTCOME-AND-"
              "EXECUTABLE-QUALIFICATION-CLOSURE-01")


def _repo_root():
    import subprocess
    return subprocess.check_output(
        ["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True).strip()


ROOT = _repo_root()
C17_EVIDENCE = os.path.join(ROOT, "docs", "acts", C17_ACT_ID, "evidence")
if C17_EVIDENCE not in sys.path:
    sys.path.insert(0, C17_EVIDENCE)
import c17_admission as M  # noqa: E402  (FROZEN predecessor, read-only)

A = M.A  # the frozen C14 trust anchor

ACT_ID = ("ACT-CLINEMM-OPD-01-C9-C2-C19-PQ-IMPLEMENTATION-FIRST-AND-FORMAL-"
          "EXECUTABLE-CLOSURE-01")
SCHEMA_RECEIPT = "c19-admission-receipt-1"
SCHEMA_CONTEXT = "c19-invocation-context-1"
V_REL = M.V_REL
CORE_DIST_REL = M.CORE_DIST_REL

C19_HARNESS = "opd01c9c2c19.pq-question-answer-successor.harness.dfy"
C19_MODEL = "opd01c9c2c19.pq-question-answer-successor.dfy"
C19_COMP_REL = V_REL + "/opd01c9c2c19.pq-correspondence-comparator.ts"
C19_TEST_REL = ("apps/vscode/src/sdk/__tests__/"
                "opd01c9c2c19.pq-question-answer-correspondence.test.ts")
C19_CONFIG_REL = "apps/vscode/vitest.config.opd01c9c2c19.ts"

# The ACTUAL C19 invoked closure roots (the harness; the model is inside it).
C19_INVOKED_HARNESS_ROOTS = (C19_HARNESS,)

# The ordered, COMPLETE step roster for each C19 kind. Order is enforced.
C19_STEP_ROSTER = {
    "c19-positive-baseline": ("dafny_build_c19", "node_c19_oracle",
                              "vitest_c19_witness"),
    "c19-positive-replay": ("dafny_build_c19", "node_c19_oracle",
                            "vitest_c19_witness"),
}
C19_KINDS = tuple(C19_STEP_ROSTER.keys())
ARTEFACT_KEYS = A.ARTEFACT_KEYS
derive_closure = M.derive_closure


def strict_documents(receipt_path, context_path):
    """C15 STRICT serialization refusal (frozen C17 helper, unchanged)."""
    return M.strict_documents(receipt_path, context_path)


def admit_c19(inv, expected_path, observed_path):
    """Admit ONLY the artefacts of a LIVE C19 trusted invocation. Fail-closed.

    Mirrors the frozen C17 admission predicate exactly, with the C19 roots,
    step roster and comparator path substituted. Every refusal reason text is
    the frozen C17 text so the control expectations stay comparable.
    """
    import subprocess

    reasons = []
    info = {}

    # 0. the trusted root: a live, unforgeable in-process record (SAME token)
    if not isinstance(inv, A.TrustedInvocation) or getattr(inv, "_seal", None) is not A._MINT:
        return False, [
            "NO LIVE TRUSTED INVOCATION: serialized/offline provenance (receipt, "
            "context, invocation id or digest agreement) can never qualify"
        ], info
    info["invocationId"] = inv.invocation_id

    # 1. runner-owned scratch must exist and be owned by THIS run
    if not os.path.isdir(inv.scratch_root) or os.path.islink(inv.scratch_root):
        reasons.append("scratch root is absent or not a directory: %s" % inv.scratch_root)
    if os.path.realpath(inv.scratch_root) != inv.scratch_real:
        reasons.append("scratch root realpath changed since generation")
    if A._inside(inv.scratch_real, inv.root):
        reasons.append("scratch root is INSIDE the repository")
    if not os.path.isfile(inv.scratch_token_path):
        reasons.append("scratch ownership token is ABSENT")
    else:
        with open(inv.scratch_token_path, encoding="utf-8") as fh:
            if fh.read().strip() != inv.invocation_id:
                reasons.append("scratch ownership token does not match the invocation")

    root = inv.root

    # 2. actual committed subject + clean worktree
    try:
        head = A.git(root, "rev-parse", "HEAD").strip()
        tree = A.git(root, "rev-parse", "HEAD^{tree}").strip()
    except subprocess.CalledProcessError:
        return False, ["cannot read git subject"], info
    info["subjectHead"] = head
    info["subjectTree"] = tree
    if head != inv.subject_head or tree != inv.subject_tree:
        reasons.append("subject changed since the invocation")
    if A.git(root, "status", "--porcelain=v1").strip():
        reasons.append("worktree is DIRTY at admission")

    # 3. staged closure: EXACT derived roster, real bytes == recorded == blob
    if not inv.staged:
        reasons.append("staged closure roster is EMPTY (declaring a closure is not staging evidence)")
    derived, derived_reasons = derive_closure(os.path.join(root, V_REL), C19_INVOKED_HARNESS_ROOTS)
    reasons.extend(derived_reasons)
    declared_names = set(inv.staged.keys())
    derived_names = set(derived)
    for m in sorted(derived_names - declared_names):
        reasons.append("staged closure roster MISSING required member %s" % m)
    for m in sorted(declared_names - derived_names):
        reasons.append("staged closure roster has UNEXPECTED extra member %s" % m)
    src_dir = os.path.join(inv.scratch_root, "src")
    for name, rec in sorted(inv.staged.items()):
        staged_p = os.path.join(src_dir, name)
        if not os.path.isfile(staged_p):
            reasons.append("staged closure member %s is ABSENT" % name)
            continue
        if A.sha256_file(staged_p) != rec["sha256"]:
            reasons.append("staged closure member %s bytes CHANGED after staging" % name)
        if A.git_blob_sha256(root, os.path.join(V_REL, name)) != rec["sha256"]:
            reasons.append("staged closure member %s != committed blob" % name)
    info["closureCount"] = len(inv.staged)
    return _admit_c19_part2(inv, expected_path, observed_path, reasons, info, root)


def _admit_c19_part2(inv, expected_path, observed_path, reasons, info, root):
    # 4. exact step roster, order, argv, cwd, exits
    want = C19_STEP_ROSTER.get(inv.kind, ())
    got = tuple(s["name"] for s in inv.steps)
    if inv.kind not in C19_STEP_ROSTER:
        reasons.append("unknown invocation kind %r (C19 kinds: %s)" % (inv.kind, list(C19_KINDS)))
    if got != tuple(want):
        reasons.append("step roster mismatch: got %s want %s" % (list(got), list(want)))
    for st in inv.steps:
        if st.get("exit") != 0:
            reasons.append("step %s exited %s" % (st.get("name"), st.get("exit")))
        if not isinstance(st.get("argv"), list) or not st["argv"]:
            reasons.append("step %s has no captured argv" % st.get("name"))
        if not st.get("cwd"):
            reasons.append("step %s has no captured cwd" % st.get("name"))

    # 5. comparator argv must invoke the VERSIONED C19 strict comparator
    if not isinstance(inv.comparator_argv, list) or not inv.comparator_argv:
        reasons.append("comparator argv is not recorded")
    elif not any(isinstance(x, str) and x.endswith(C19_COMP_REL) for x in inv.comparator_argv):
        reasons.append("comparator argv does not invoke the C19 comparator %s" % C19_COMP_REL)

    # 6. artefacts: actual raw bytes AND actual executable files
    for label, raw_path, real_root in (
            ("expected", expected_path, inv.scratch_real),
            ("observed", observed_path, os.path.join(root, os.path.dirname(CORE_DIST_REL)))):
        art = inv.artefacts.get(label)
        if not isinstance(art, dict) or set(art.keys()) != ARTEFACT_KEYS:
            reasons.append("artefact %s is malformed" % label)
            continue
        if not os.path.isfile(raw_path):
            reasons.append("%s raw artefact is ABSENT: %s" % (label, raw_path))
            continue
        if A.sha256_file(raw_path) != art["sha256"]:
            reasons.append("%s raw bytes are not the invocation artefact" % label)
        if os.path.getsize(raw_path) != art["sizeBytes"]:
            reasons.append("%s raw size is not the invocation size" % label)
        ident = A._artefact_identity(art["executablePath"], real_root, reasons, label)
        if ident is None:
            continue
        if ident["sha256"] != art["executableSha256"]:
            reasons.append("%s ACTUAL executable sha256 != recorded identity" % label)
        if ident["sizeBytes"] != art["executableSizeBytes"]:
            reasons.append("%s ACTUAL executable size != recorded size" % label)
        if os.path.basename(ident["realpath"]) != art["executableName"]:
            reasons.append("%s ACTUAL executable name != recorded name" % label)

    info["participantCount"] = len(inv.staged)
    return (len(reasons) == 0), reasons, info
