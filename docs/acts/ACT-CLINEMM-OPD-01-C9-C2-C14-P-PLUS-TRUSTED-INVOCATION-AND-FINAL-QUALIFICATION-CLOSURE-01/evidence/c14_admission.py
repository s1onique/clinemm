#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C14 — trusted-invocation admission (QUALIFICATION-ONLY).

Closes the two reproduced C13 admission false acceptances:

  R1  a caller-supplied, coherently relabelled receipt/context pair on historical
      raw bytes was accepted as a fresh qualification. C14 has NO qualifying path
      that accepts serialized provenance: qualification requires a LIVE
      `TrustedInvocation` minted in-process by the runner (mint_invocation) during
      an execution this process actually performed. Its scratch root must exist,
      be owned by this run (token file), and be outside the repository. Offline
      reading of serialized records is HISTORICAL_INTEGRITY_ONLY and can never
      return a qualifying verdict nor dispatch the comparator.

  R2  a declared executable identity (name/sha256/size) was never checked against
      a real file. C14 records the ACTUAL on-disk executable path at the
      invocation boundary and verifies, at admission and again immediately before
      and after comparator dispatch, that it exists, is a regular non-symlink
      file, resolves inside the runner-owned scratch (or the admitted compiled SDK
      output for the observed artefact), has positive size and the recorded
      SHA-256.

The trust anchor is the actual in-process captured invocation, not a serialized
record that can be copied and recomputed. It does not defend against code
running inside the trusted runner/OS.
"""
import hashlib
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True

ACT_ID = "ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-QUALIFICATION-CLOSURE-01"
C13_ACT_ID = "ACT-CLINEMM-OPD-01-C9-C2-C13-P-PLUS-RECEIPT-ADMISSION-AND-SDK-FRESHNESS-CLOSURE-01"
SCHEMA_RECEIPT = "c14-admission-receipt-1"
SCHEMA_CONTEXT = "c14-invocation-context-1"
V_REL = "tools/formal-verification/verification"
C11_COMP_REL = V_REL + "/opd01c9c2c11.p-plus-correspondence-comparator.ts"
C9_COMP_REL = V_REL + "/opd01c9c2c9.correspondence-comparator.ts"
CORE_DIST_REL = "sdk/packages/core/dist/index.js"

C12_HARNESS = "opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy"
C11_HARNESS = "opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy"
C9_HARNESS = "opd01c9c2c9.registered-bound-start-successor.harness.dfy"
C11_TEST = "apps/vscode/src/sdk/__tests__/opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts"
C9_TEST = "apps/vscode/src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts"
INVOKED_HARNESS_ROOTS = (C12_HARNESS, C11_HARNESS, C9_HARNESS)

STEP_ROSTER = {
    "positive-baseline": (
        "dafny_build_c12", "node_c12", "dafny_build_c11", "node_c11",
        "dafny_build_c9", "vitest_c11_witness",
    ),
    "positive-replay": (
        "dafny_build_c12", "node_c12", "dafny_build_c11", "node_c11",
        "dafny_build_c9", "vitest_c11_witness",
    ),
    "c9-conservation": ("dafny_build_c9", "node_c9", "vitest_c9_witness"),
}

_HEX = set("0123456789abcdef")
_MINT = object()
ARTEFACT_KEYS = frozenset((
    "sha256", "sizeBytes", "executableName", "executablePath",
    "executableSha256", "executableSizeBytes",
))


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def sha256_bytes(b):
    return hashlib.sha256(b).hexdigest()


def is_sha256(v):
    return isinstance(v, str) and len(v) == 64 and set(v) <= _HEX


def git(root, *args):
    return subprocess.check_output(
        ["git", *args], cwd=root, text=True, stderr=subprocess.DEVNULL)


def git_blob_sha256(root, rel):
    raw = subprocess.run(["git", "show", "HEAD:" + rel], cwd=root,
                         capture_output=True)
    if raw.returncode != 0:
        return None
    return hashlib.sha256(raw.stdout).hexdigest()


def repo_root():
    return subprocess.check_output(
        ["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True).strip()


def c13_helpers():
    """Reuse the FROZEN C13 closure derivation (read-only import)."""
    root = repo_root()
    c13 = os.path.join(root, "docs/acts", C13_ACT_ID, "evidence")
    if c13 not in sys.path:
        sys.path.insert(0, c13)
    import c13_admission as C13A  # noqa: E402
    return C13A


class TrustedInvocation:
    """Runner-private in-memory generation record.

    Minted ONLY by `mint_invocation` inside this module while a real execution is
    in flight. `_seal` is an unforgeable module-private sentinel, so a dict or
    JSON-derived object can never pass as one.
    """

    __slots__ = ("_seal", "invocation_id", "scratch_root", "scratch_real",
                 "scratch_token_path", "subject_head", "subject_tree", "staged",
                 "steps", "artefacts", "comparator_argv", "kind", "root", "cache")

    def __init__(self, seal):
        if seal is not _MINT:
            raise TypeError("TrustedInvocation is minted only by the C14 runner")
        self._seal = seal


def mint_invocation(*, invocation_id, scratch_root, scratch_token_path,
                    subject_head, subject_tree, staged, steps, artefacts,
                    comparator_argv, kind, root, cache):
    inv = TrustedInvocation(_MINT)
    inv.invocation_id = invocation_id
    inv.scratch_root = scratch_root
    inv.scratch_real = os.path.realpath(scratch_root)
    inv.scratch_token_path = scratch_token_path
    inv.subject_head = subject_head
    inv.subject_tree = subject_tree
    inv.staged = staged
    inv.steps = steps
    inv.artefacts = artefacts
    inv.comparator_argv = comparator_argv
    inv.kind = kind
    inv.root = os.path.realpath(root)
    inv.cache = cache
    return inv


def _inside(child, parent):
    return child == parent or child.startswith(parent + os.sep)


def _artefact_identity(path, expected_real_root, reasons, label):
    """Validate an ACTUAL executable file, never a declaration."""
    if not isinstance(path, str) or not path or not os.path.isabs(path):
        reasons.append("%s executablePath is not an absolute recorded path" % label)
        return None
    if os.path.islink(path):
        reasons.append("%s executable is a symlink" % label)
        return None
    if not path.endswith((".js", ".mjs", ".cjs")):
        reasons.append("%s executable is not a real compiled .js artifact: %s"
                       % (label, os.path.basename(path)))
        return None
    if not os.path.isfile(path):
        reasons.append("%s executable is ABSENT on disk: %s" % (label, path))
        return None
    real = os.path.realpath(path)
    if not _inside(real, expected_real_root):
        reasons.append("%s executable realpath %s escapes the admitted root %s"
                       % (label, real, expected_real_root))
        return None
    size = os.path.getsize(path)
    if size <= 0:
        reasons.append("%s executable size is not positive" % label)
        return None
    return {"realpath": real, "sizeBytes": size, "sha256": sha256_file(path)}


def admit(inv, expected_path, observed_path):
    """Admit ONLY the artefacts of a LIVE trusted invocation. Fail-closed."""
    reasons = []
    info = {}

    # 0. the trusted root: a live, unforgeable in-process record
    if not isinstance(inv, TrustedInvocation) or getattr(inv, "_seal", None) is not _MINT:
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
    if _inside(inv.scratch_real, inv.root):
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
        head = git(root, "rev-parse", "HEAD").strip()
        tree = git(root, "rev-parse", "HEAD^{tree}").strip()
    except subprocess.CalledProcessError:
        return False, ["cannot read git subject"], info
    info["subjectHead"] = head
    info["subjectTree"] = tree
    if head != inv.subject_head or tree != inv.subject_tree:
        reasons.append("subject changed since the invocation")
    if git(root, "status", "--porcelain=v1").strip():
        reasons.append("worktree is DIRTY at admission")

    # 3. staged closure: EXACT derived roster, real bytes == recorded == blob
    if not inv.staged:
        reasons.append("staged closure roster is EMPTY (declaring a closure is not "
                       "staging evidence)")
    derived_reasons = []
    derived = c13_helpers().derive_closure(
        os.path.join(root, V_REL), INVOKED_HARNESS_ROOTS, derived_reasons)
    if derived_reasons:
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
        if sha256_file(staged_p) != rec["sha256"]:
            reasons.append("staged closure member %s bytes CHANGED after staging" % name)
        if git_blob_sha256(root, os.path.join(V_REL, name)) != rec["sha256"]:
            reasons.append("staged closure member %s != committed blob" % name)
    info["closureCount"] = len(inv.staged)

    # 4. exact step roster, order, argv, cwd, exits
    want = STEP_ROSTER.get(inv.kind, ())
    got = tuple(s["name"] for s in inv.steps)
    if inv.kind not in STEP_ROSTER:
        reasons.append("unknown invocation kind %r" % inv.kind)
    if got != tuple(want):
        reasons.append("step roster mismatch: got %s want %s" % (list(got), list(want)))
    for st in inv.steps:
        if st.get("exit") != 0:
            reasons.append("step %s exited %s" % (st.get("name"), st.get("exit")))
        if not isinstance(st.get("argv"), list) or not st["argv"]:
            reasons.append("step %s has no captured argv" % st.get("name"))
        if not st.get("cwd"):
            reasons.append("step %s has no captured cwd" % st.get("name"))

    # 5. comparator argv must invoke the FROZEN strict comparator
    if not isinstance(inv.comparator_argv, list) or not inv.comparator_argv:
        reasons.append("comparator argv is not recorded")
    else:
        want_comp = C9_COMP_REL if inv.kind == "c9-conservation" else C11_COMP_REL
        if not any(isinstance(x, str) and x.endswith(want_comp)
                   for x in inv.comparator_argv):
            reasons.append("comparator argv does not invoke the frozen comparator %s"
                           % want_comp)

    # 6. artefacts: actual raw bytes AND actual executable files
    for label, raw_path, real_root in (
            ("expected", expected_path, inv.scratch_real),
            ("observed", observed_path,
             os.path.join(root, os.path.dirname(CORE_DIST_REL)))):
        art = inv.artefacts.get(label)
        if not isinstance(art, dict) or set(art.keys()) != ARTEFACT_KEYS:
            reasons.append("artefact %s is malformed" % label)
            continue
        if not os.path.isfile(raw_path):
            reasons.append("%s raw artefact is ABSENT: %s" % (label, raw_path))
            continue
        if sha256_file(raw_path) != art["sha256"]:
            reasons.append("%s raw bytes are not the invocation artefact" % label)
        if os.path.getsize(raw_path) != art["sizeBytes"]:
            reasons.append("%s raw size is not the invocation size" % label)
        ident = _artefact_identity(art["executablePath"], real_root, reasons, label)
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


def recheck_executables(inv, expected_path, observed_path):
    """Re-verify raw + executable bytes at a use boundary."""
    reasons = []
    for label, raw_path in (("expected", expected_path), ("observed", observed_path)):
        art = inv.artefacts.get(label, {})
        if not os.path.isfile(raw_path) or sha256_file(raw_path) != art.get("sha256"):
            reasons.append("%s raw bytes changed at the dispatch boundary" % label)
        p = art.get("executablePath")
        if not p or not os.path.isfile(p) or sha256_file(p) != art.get("executableSha256"):
            reasons.append("%s executable bytes changed at the dispatch boundary" % label)
    return reasons


class Dispatcher:
    """The REAL comparator dispatch boundary: counts actual subprocess runs."""

    def __init__(self):
        self.count = 0
        self.records = []

    def dispatch(self, inv, expected_path, observed_path, argv, out_path=None):
        pre = recheck_executables(inv, expected_path, observed_path)
        if pre:
            raise AssertionError("dispatch on a refused/broken pair: %s" % pre)
        proc = subprocess.run(argv, cwd=inv.root, capture_output=True, text=True)
        self.count += 1
        raw = (proc.stdout or "") + (proc.stderr or "")
        if out_path:
            with open(out_path, "w", encoding="utf-8") as fh:
                fh.write(raw)
        post = recheck_executables(inv, expected_path, observed_path)
        rec = {
            "argv": [str(x) for x in argv],
            "cwd": inv.root,
            "exit": proc.returncode,
            "stdoutSha256": sha256_bytes(raw.encode()),
            "stdoutBytes": len(raw.encode()),
            "recheckAfter": post,
        }
        self.records.append(rec)
        return rec, raw, post


def offline_verify(receipt_path, context_path, expected_path, observed_path):
    """Read serialized provenance. NEVER qualifying, NEVER dispatches."""
    out = {
        "classification": "HISTORICAL_INTEGRITY_ONLY",
        "qualifying": False,
        "comparatorDispatches": 0,
        "documents": {},
    }
    for label, p in (("receipt", receipt_path), ("context", context_path),
                     ("expected", expected_path), ("observed", observed_path)):
        out["documents"][label] = {
            "path": p,
            "exists": os.path.isfile(p),
            "sha256": sha256_file(p) if os.path.isfile(p) else "",
        }
    try:
        r = json.load(open(receipt_path, encoding="utf-8"))
        ctx = json.load(open(context_path, encoding="utf-8"))
        out["documents"]["receiptSha256MatchesContext"] = (
            r.get("invocationContextSha256") == sha256_file(context_path))
        out["documents"]["invocationIdsAgree"] = (
            r.get("invocationId") == ctx.get("invocationId"))
        out["documents"]["declaredVerifiable"] = {
            "subjectHead": r.get("subjectHead"),
            "subjectTree": r.get("subjectTree"),
            "invocationId": r.get("invocationId"),
        }
    except Exception as exc:  # noqa: BLE001
        out["documents"]["parseError"] = str(exc)
    out["refusal"] = ("offline/serialized provenance cannot qualify: the trust anchor "
                      "is a live in-process captured invocation")
    return out

