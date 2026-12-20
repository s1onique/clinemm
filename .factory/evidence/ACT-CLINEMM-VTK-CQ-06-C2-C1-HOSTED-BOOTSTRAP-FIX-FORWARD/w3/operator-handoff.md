# W3 — operator handoff (hosted GREEN pending)

## Why the handoff is required

The fix-forward source is committed on local `main` and locally GREEN (B01–B04).
This sandbox has NO remote access to `s1onique/clinemm`:

```
gh auth status   -> github.com: Failed to log in to github.com account alexclear
                    ("The token in default is invalid")
git ls-remote    -> Load key "…/.ssh/id_ed25519": Operation not permitted
                    git@github.com: Permission denied (publickey)
```

No credential was read, created or requested; no repository policy was bypassed.
Per the ACT, the operator performs the ordinary authorized push/dispatch from the
existing authenticated terminal.

## Exact operator sequence

```bash
# 0) sanity: the fixed commit must be on local main and the tree clean
git rev-parse HEAD && git rev-parse 'HEAD^{tree}' && git status --short
#    expected: the FINAL commit of this ACT (see w4/terminal-report.md),
#    only untracked = nothing (evidence committed)

# 1) ordinary push (no force)
git push origin main

# 2) ONE new bounded read-only admission dispatch bound to the corrected head
gh workflow run vtk-qualification-freshness.yml \
  -R s1onique/clinemm \
  --ref main \
  -f mode=runner-admission \
  -f expected_head="$(git rev-parse HEAD)"

# 3) observe the NEW run identity
gh run list -R s1onique/clinemm \
  -w vtk-qualification-freshness.yml \
  --event workflow_dispatch \
  --limit 3

# 4) read the dedicated read-only admission job of that run
gh run view <RUN_ID> -R s1onique/clinemm --json headSha,attempt,event,jobs
gh run view <RUN_ID> -R s1onique/clinemm --job <ADMISSION_JOB_ID> --log \
  | grep -E 'CQ06_|ADMITTED|admitted|bootstrap'

# 5) retrieve the run-specific artifact
gh run download <RUN_ID> -R s1onique/clinemm \
  -n cq06-runner-admission-<RUN_ID> -D /tmp/cq06-admission-<RUN_ID>
cat /tmp/cq06-admission-<RUN_ID>/cq06-runner-admission.json
```

## What the hosted witness must show (acceptance)

- `CQ06_BOOTSTRAP_NIX_BIN_DIR=…`, both `CQ06_BOOTSTRAP_SUMMARY=<dafny>|<z3>|<node>|<dafny
  path>` on ONE line and `CQ06_BOOTSTRAP_OK=1` from the bootstrap step;
- the LATER admitted-wrapper step finds `nix` (F2) and runs the probe;
- artifact JSON `cq06c2-runner-admission-v1`: `subject.head` = the dispatched
  corrected head, `preflight.ok=true`, `effectiveToolchain` dafny `4.11.0` /
  z3 `4.16.0` / node `v22.22.3` / elm `0.19.2`, `disposableCleanBuild.ok=true`,
  `loaderCorrespondence.admitted=true` + `refusedTampered=true`,
  `canonicalConservation.conserved=true`, `admitted: true`;
- `runner.*` + `setupIdentity.*` populated by the real `macos-15` runner.

The overall workflow may still report the independent CQ-04 renewal-budget
failures; those are out of scope and must NOT be weakened.

## Do NOT

- Do not run anything against the old failed run ID `50640663627`/job
  `156262507489`; do not re-dispatch the defective SHA
  `2767b0f3797b2278df961dd3edd9eeefcbe8f62c`.
- Do not set `CQ06_UNATTENDED_ACTIVATION` in this ACT — activation requires the
  separate one-time operator approval that follows a successful hosted admission.
- Do not treat dispatch, queue or job start as hosted success.

## What to do with the result

Report back the run ID / attempt / event / headSha, the admission job ID and the
artifact JSON (or its URL). Then the disposition moves from D2
(`CQ06_C2_C1_BOOTSTRAP_SOURCE_FIXED_HOSTED_PENDING`) to D1
(`CQ06_C2_C1_HOSTED_BOOTSTRAP_ADMISSION_CLOSED`) only when `admitted: true` is
observed in the artifact of a NEW run whose `headSha` equals the corrected
commit. A08a/A08b qualification/publication/reuse stay NOT_EXECUTED until the
separate one-time activation.
