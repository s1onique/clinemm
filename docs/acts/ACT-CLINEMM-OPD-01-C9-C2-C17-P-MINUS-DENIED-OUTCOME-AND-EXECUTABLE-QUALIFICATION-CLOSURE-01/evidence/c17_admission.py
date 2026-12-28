#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C17 — VERSIONED C17 P- trusted-invocation ADAPTER.

Minimal, versioned adapter over the FROZEN C14 trust anchor. It adds ONLY the
C17-specific roots, ordered step roster, comparator path and artefact roots.

  * the SAME in-process trusted token: `A.TrustedInvocation` minted only by
    `A.mint_invocation` while a real execution is in flight (a serialized record
    can never pass);
  * the SAME real comparator dispatch boundary: `A.Dispatcher`;
  * the C15 STRICT serialized duplicate-identity-key refusal: `S.strict_json_load`;
  * NO relabelling of C17 as P+, NO mutation of the shared C14/C15 registry, NO
    bypass of existing authority, NO production or formal-model edit.

The frozen C14 module is imported READ-ONLY and never modified.
QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
"""
import hashlib
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True

ACT_ID = "ACT-CLINEMM-OPD-01-C9-C2-C17-P-MINUS-DENIED-OUTCOME-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01"
C14_ACT_ID = "ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-QUALIFICATION-CLOSURE-01"
C15_ACT_ID = "ACT-CLINEMM-OPD-01-C9-C2-C15-P-PLUS-RESIDUAL-MUTANT-AND-PROOF-RECEIPT-CLOSURE-01"
SCHEMA_RECEIPT = "c17-admission-receipt-1"
SCHEMA_CONTEXT = "c17-invocation-context-1"


def repo_root():
    return subprocess.check_output(
        ["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True).strip()


ROOT = repo_root()
sys.path.insert(0, os.path.join(ROOT, "docs", "acts", C14_ACT_ID, "evidence"))
sys.path.insert(0, os.path.join(ROOT, "docs", "acts", C15_ACT_ID, "evidence"))
import c14_admission as A  # noqa: E402  (FROZEN predecessor, read-only)
import c15_admission as S  # noqa: E402  (FROZEN C15 strict serialization)

V_REL = A.V_REL
C17_HARNESS = "opd01c9c2c17.p-minus-decision-terminal-successor.harness.dfy"
C17_MODEL = "opd01c9c2c17.p-minus-decision-terminal-successor.dfy"
C17_COMP_REL = V_REL + "/opd01c9c2c17.p-minus-correspondence-comparator.ts"
C17_TEST_REL = "apps/vscode/src/sdk/__tests__/opd01c9c2c16.p-minus-decision-terminal-correspondence.test.ts"
C17_CONFIG_REL = "apps/vscode/vitest.config.opd01c9c2c16.ts"
CORE_DIST_REL = A.CORE_DIST_REL

# The ACTUAL C17 invoked closure roots (the harness; the model is inside it).
C17_INVOKED_HARNESS_ROOTS = (C17_HARNESS,)

# The ordered, COMPLETE step roster for each C17 kind. Order is enforced.
C17_STEP_ROSTER = {
    "c17-positive-baseline": ("dafny_build_c17", "node_c17_oracle", "vitest_c17_witness"),
    "c17-positive-replay": ("dafny_build_c17", "node_c17_oracle", "vitest_c17_witness"),
}
C17_KINDS = tuple(C17_STEP_ROSTER.keys())
ARTEFACT_KEYS = A.ARTEFACT_KEYS


def derive_closure(vdir, roots):
    """Derive the ACTUAL include closure reachable from the C17 roots."""
    seen, order, reasons = set(), [], []

    def walk(name):
        if name in seen:
            return
        seen.add(name)
        order.append(name)
        src = os.path.join(vdir, name)
        if not os.path.isfile(src):
            reasons.append("closure member %s is ABSENT" % name)
            return
        with open(src, encoding="utf-8") as fh:
            text = fh.read()
        for inc in re.findall(r'^include "([^"]+)"', text, re.M):
            walk(inc)

    for r in roots:
        walk(r)
    return order, reasons


def admit_c17(inv, expected_path, observed_path):
    """Admit ONLY the artefacts of a LIVE C17 trusted invocation. Fail-closed."""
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
    derived, derived_reasons = derive_closure(os.path.join(root, V_REL), C17_INVOKED_HARNESS_ROOTS)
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
    return _admit_c17_part2(inv, expected_path, observed_path, reasons, info, root)


def _admit_c17_part2(inv, expected_path, observed_path, reasons, info, root):
    # 4. exact step roster, order, argv, cwd, exits
    want = C17_STEP_ROSTER.get(inv.kind, ())
    got = tuple(s["name"] for s in inv.steps)
    if inv.kind not in C17_STEP_ROSTER:
        reasons.append("unknown invocation kind %r (C17 kinds: %s)" % (inv.kind, list(C17_KINDS)))
    if got != tuple(want):
        reasons.append("step roster mismatch: got %s want %s" % (list(got), list(want)))
    for st in inv.steps:
        if st.get("exit") != 0:
            reasons.append("step %s exited %s" % (st.get("name"), st.get("exit")))
        if not isinstance(st.get("argv"), list) or not st["argv"]:
            reasons.append("step %s has no captured argv" % st.get("name"))
        if not st.get("cwd"):
            reasons.append("step %s has no captured cwd" % st.get("name"))

    # 5. comparator argv must invoke the VERSIONED C17 strict comparator
    if not isinstance(inv.comparator_argv, list) or not inv.comparator_argv:
        reasons.append("comparator argv is not recorded")
    elif not any(isinstance(x, str) and x.endswith(C17_COMP_REL) for x in inv.comparator_argv):
        reasons.append("comparator argv does not invoke the C17 comparator %s" % C17_COMP_REL)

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


def strict_documents(receipt_path, context_path):
    """C15 STRICT serialization refusal at the consumed provenance seam."""
    out = {}
    for label, p in (("receipt", receipt_path), ("context", context_path)):
        try:
            doc = S.strict_json_load(p)
            out[label] = {"parsed": True, "keyCount": len(doc)}
        except S.DuplicateKeyError as exc:
            out[label] = {"parsed": False, "error": str(exc)}
        except Exception as exc:  # noqa: BLE001
            out[label] = {"parsed": False, "error": str(exc)}
    return out
