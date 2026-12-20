# CQ-06-C2 — ONE-TIME OPERATOR HANDOFF (read-only hosted runner admission)

The sandbox cannot authenticate to `s1onique/clinemm`. The bootstrap source is
committed on the local `main` (see terminal report for the exact commit/tree).
Nothing below touches credentials: use the normal workstation terminal and your
existing authenticated `gh` login. Do NOT paste tokens, keys or environment dumps.

## 1. Publish the committed bootstrap source to `main`

Ordinary fast-forward push (no force, no branch-policy change):

```
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
git log --oneline -2                 # confirm the ACT commit on local main
git push origin main                 # ordinary push, no --force
gh api repos/s1onique/clinemm/branches/main --jq .commit.sha   # confirm new remote HEAD
```

Changed paths (all ACT-owned): the workflow
`.github/workflows/vtk-qualification-freshness.yml`, four new files under
`tools/formal-verification/status/` (`ci-runner-bootstrap.sh`,
`ci-admitted-command.sh`, `ci-runner-admission.ts`,
`ci-runner-admission.test.ts`) and this evidence root.

## 2. Dispatch the bounded READ-ONLY admission run (one job, macos-15)

The workflow `vtk-qualification-freshness` is present on `main` and declares
`workflow_dispatch` with inputs `mode` (default `diagnose`) and `expected_head`.
Bind the dispatch to the exact pushed commit:

```
HEAD=$(git rev-parse HEAD)
gh workflow run vtk-qualification-freshness.yml --ref main \
  -f mode=runner-admission -f expected_head="$HEAD"
```

UI equivalent: Actions → `vtk-qualification-freshness` → Run workflow → branch
`main` → `mode = runner-admission`, `expected_head = <40-hex HEAD>` → Run.

What runs (bounded): ONLY the `runner-admission` job (55 min timeout, macos-15
arm64, contents: read, no publication). The activation variable is NOT required
and the job is NOT a required check. Purchased-runner note: the required check
`qualification-freshness` (ubuntu-latest, ~1–2 min) still runs on the same
dispatch; it is read-only. Other enrolled jobs skip (activation not authorized).

Cost/time bound: one macos-15 job, worst case 55 min (first run also fetches
the pinned nix toolchain + `bun install`). If the repository is at the run time
on the pushed HEAD, the `Refuse dispatch bound to a different revision` step
passes; if `main` has advanced it exits 3 and you must re-dispatch with the
new HEAD (the refusal is intentional).

## 3. Retrieve the nonsecret machine-readable admission evidence

```
gh run list --workflow=vtk-qualification-freshness.yml --limit 5 \
  --json databaseId,headSha,event,conclusion,status,createdAt
gh run view <RUN_ID> --json headSha,event,attempt,conclusion,jobs \
  --jq '{head:.headSha,event:.event,attempt:.attempt,conclusion:.conclusion,jobs:[.jobs[]|{name,conclusion}]}'
gh run download <RUN_ID> -n cq06-runner-admission-<RUN_ID> -D /tmp/cq06c2-admission
cat /tmp/cq06c2-admission/cq06-runner-admission.json
```

The artifact `cq06-runner-admission.json` is the machine-readable admission
report (`admitted`, `reasons`, `runner.imageOs/imageVersion/macos`, `platform`,
`effectiveToolchain`, `setupIdentity.*Sha256`, `disposableCleanBuild`,
`loaderCorrespondence`, `canonicalConservation`). Give the ACT:
run ID / attempt / event / headSha, the JSON contents and the job conclusion.

## 4. Then (only after admission succeeds) — activation

With admission green, the operator-approved publication route confirmed, and
the branch-protection/required-check policy explicitly approved, set the
one-time variable via Settings → Secrets and variables → Actions → Variables
(or `gh variable set CQ06_UNATTENDED_ACTIVATION --body authorized`). Do NOT set
it before admission. The next trusted main push of a supported relevant
revision supplies the A08a witness; a later unrelated revision supplies A08b.
