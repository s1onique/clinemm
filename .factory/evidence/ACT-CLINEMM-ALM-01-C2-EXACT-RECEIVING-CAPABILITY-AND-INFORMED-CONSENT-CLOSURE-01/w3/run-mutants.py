#!/usr/bin/env python3
"""ACT-CLINEMM-ALM-01-C2 (W3a) — nine predeclared semantic mutants of the C2 contract.

Each mutant is a single semantic edit at its intended obligation. The mutant is
applied to the ACT-owned contract copy, `dafny verify` is run, the killed lemmas
are read from the verifier diagnostics, then the file is restored byte-identically
and the post-restore verify+audit are re-run.
"""
import hashlib
import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path("/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm")
CONTRACT = ROOT / "tools/formal-verification/verification/alm01c2.receiving-consent.dfy"
OUT = ROOT / ".factory/evidence/ACT-CLINEMM-ALM-01-C2-EXACT-RECEIVING-CAPABILITY-AND-INFORMED-CONSENT-CLOSURE-01/w3"

MUTANTS = [
    {
        "id": "M01",
        "obligation": "preview alone or legacy direct Learn activation mints consent",
        "expected": ["PreviewNoAuthority"],
        "edits": [(
            "    ConsentState(s.owner, s.generation, s.selection, s.hasBinding, s.bindingDigest,\n      true, Proposal(id, s.owner, s.generation, digest), false)",
            "    ConsentState(s.owner, s.generation, LearnSelected, true, digest,\n      true, Proposal(id, s.owner, s.generation, digest), false)",
            1,
        )],
    },
    {
        "id": "M02",
        "obligation": "confirm a different/stale preview identity or changed envelope",
        "expected": ["MismatchedProposalNeverBinds", "ConfirmedEnvelopeConserved"],
        "edits": [(
            "    if s.hasProposal && !s.consumed &&\n       s.proposal.id == id &&\n       s.proposal.owner == s.owner &&\n       s.proposal.generation == s.generation &&\n       s.proposal.digest == digest\n",
            "    if s.hasProposal && !s.consumed &&\n       s.proposal.owner == s.owner &&\n       s.proposal.generation == s.generation\n",
            1,
        )],
    },
    {
        "id": "M03",
        "obligation": "ignore the owner/epoch/generation fence at confirmation",
        "expected": ["StaleProposalNeverBinds"],
        "edits": [(
            "    if s.hasProposal && !s.consumed &&\n       s.proposal.id == id &&\n       s.proposal.owner == s.owner &&\n       s.proposal.generation == s.generation &&\n       s.proposal.digest == digest\n",
            "    if s.hasProposal && !s.consumed &&\n       s.proposal.id == id &&\n       s.proposal.digest == digest\n",
            1,
        )],
    },
    {
        "id": "M04",
        "obligation": "substitute stored digest equality for actual receiving capability equality",
        "expected": ["StartRequiresExactReceivingCapability"],
        "edits": [("    r.capabilityDigest == r.bindingDigest &&\n", "", 2)],
    },
    {
        "id": "M05",
        "obligation": "omit the receiving capability nonexpansion condition",
        "expected": ["ReceivingCapabilityNonexpansionRequired"],
        "edits": [
            ("    r.capabilityNonexpanding &&\n", "", 1),
            ("    r.confirmedDigest == r.bindingDigest &&\n    r.capabilityNonexpanding\n",
             "    r.confirmedDigest == r.bindingDigest\n", 1),
        ],
    },
    {
        "id": "M06",
        "obligation": "drop the mandatory prepare-success requirement",
        "expected": ["UnavailableBackendOrFailedPrepareNeverStarts"],
        "edits": [("    r.prepared && r.preparedMatchesHanded &&\n", "    r.preparedMatchesHanded &&\n", 1)],
    },
    {
        "id": "M07",
        "obligation": "drop the final live-consent/authority check after prepare",
        "expected": ["RevocationDuringPreparePreventsStart"],
        "edits": [(
            "    r.ownerLive && r.finalConsentLive &&\n    r.finalGeneration == r.bindingGeneration &&\n",
            "    r.ownerLive &&\n",
            1,
        )],
    },
    {
        "id": "M08",
        "obligation": "ignore actual prepared subject/capability drift during prepare",
        "expected": ["PreparedDriftDuringPreparePreventsStart"],
        "edits": [("    r.prepared && r.preparedMatchesHanded &&\n", "    r.prepared &&\n", 1)],
    },
    {
        "id": "M09",
        "obligation": "allow authority reuse after revocation (the Learn binding is not invalidated)",
        "expected": ["InvalidationClearsBinding"],
        "edits": [(
            "  function Revoke(s: ConsentState): ConsentState {\n    ConsentState(s.owner, s.generation + 1, AllSelected, false, 0, false, s.proposal, false)\n  }",
            "  function Revoke(s: ConsentState): ConsentState {\n    ConsentState(s.owner, s.generation + 1, s.selection, s.hasBinding, s.bindingDigest, false, s.proposal, false)\n  }",
            1,
        )],
    },
]


def sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def run(cmd):
    p = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def lemma_at(lines, ln):
    for i in range(min(ln, len(lines)) - 1, -1, -1):
        m = re.match(r"\s*lemma\s+(\w+)", lines[i])
        if m:
            return m.group(1)
    return None


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    orig = CONTRACT.read_bytes()
    sha_before = sha(orig)
    text = orig.decode()
    rel = str(CONTRACT.relative_to(ROOT))
    results = []
    for mut in MUTANTS:
        t = text
        for old, new, count in mut["edits"]:
            got = t.count(old)
            assert got == count, f"{mut['id']}: edit occurrences {got} != {count}: {old[:50]!r}"
            t = t.replace(old, new)
        CONTRACT.write_text(t)
        rc, out = run(["dafny", "verify", rel])
        (OUT / f"{mut['id']}.out.txt").write_text(out)
        lines = t.splitlines()
        killed = []
        for m in re.finditer(r"\.dfy\((\d+),(\d+)\)", out):
            name = lemma_at(lines, int(m.group(1)))
            if name and name not in killed:
                killed.append(name)
        killed_at_intended = all(e in killed for e in mut["expected"])
        CONTRACT.write_bytes(orig)
        assert sha(CONTRACT.read_bytes()) == sha_before, f"{mut['id']}: restore not byte-identical"
        results.append({
            "id": mut["id"],
            "obligation": mut["obligation"],
            "edits": [[o, n] for o, n, _ in mut["edits"]],
            "verify_exit": rc,
            "killed_lemmas": killed,
            "expected": mut["expected"],
            "killed_at_intended": killed_at_intended,
            "source_sha256_after_restore": sha(CONTRACT.read_bytes()),
        })
        print(mut["id"], "exit", rc, "killed", killed, "intended", killed_at_intended)
    rc_v, out_v = run(["dafny", "verify", rel])
    rc_a, out_a = run(["dafny", "audit", rel])
    (OUT / "post-restore-verify.txt").write_text(out_v)
    (OUT / "post-restore-audit.txt").write_text(out_a)
    receipt = {
        "act": "ACT-CLINEMM-ALM-01-C2",
        "item": "c2-formal",
        "contract": rel,
        "contract_sha256": sha_before,
        "mutants": results,
        "mutants_all_killed_at_intended": all(r["killed_at_intended"] for r in results),
        "mutants_all_restored": all(r["source_sha256_after_restore"] == sha_before for r in results),
        "post_restore_verify": {"exit": rc_v, "summary": [l for l in out_v.splitlines() if "verified" in l]},
        "post_restore_audit": {"exit": rc_a, "summary": [l for l in out_a.splitlines() if "auditor" in l]},
    }
    (OUT / "mutants-receipt.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print("ALL_INTENDED", receipt["mutants_all_killed_at_intended"], "ALL_RESTORED", receipt["mutants_all_restored"])


if __name__ == "__main__":
    main()
