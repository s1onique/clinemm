# ACT-LEAMAS-FWL-CANONICAL-ACT-PATH-DELIVERY-01-AMENDMENT-01 — REPORT

**C1:** `GO_LOCAL_DELIVERY`
**PARENT_ACT:** `ACT-LEAMAS-FWL-CANONICAL-ACT-PATH-DELIVERY-01`
**PREDECESSOR:** `ACT-CLINEMM-FWL-CANONICAL-ACT-PATH-01` (`CLOSED_CLEAN`)
**LEAMAS_REVIEWED_HEAD:** `2b8587fa8d6feee28bcbe6223ac9e70102d22acf`
**QUALIFIED_SOURCE:** `9e02797aee4c2f3d39ac63c318e5c9778024f4f1`
**PREVIOUS_CONSUMER_PIN:** `6af59a597d35a8142103fd4d7da6542c7e8e2875`
**TARGETS:** Leamas (source) and ClineMM (provisioning pin and consumer)

**Terminal disposition:** `PARTIAL_DELIVERY_AWAITING_CI`

Source qualification is conserved, the qualified source is published and remotely
retrievable, the consumer pin is durably committed, and the consumer matrix passes
with the exact provisioned executable. The one mandatory witness still missing is an
**actual remote CI execution receipt for the consumer revision that carries the new
pin**: the pin commit is committed but not published, publication authority was not
delegated to this run, and no credential is available in this sandbox.

This amendment did NOT repeat the ClineMM filesystem migration, did NOT redesign the
ledger validator, and did NOT re-run the full Leamas implementation qualification.

---

## W0 — Recovered delivery state (observed, not assumed)

| Item | Value |
| --- | --- |
| Leamas path / origin / clone URL | `~/Projects/SPbNIX/leamas` / `git@github.com:s1onique/leamas.git` / `https://github.com/s1onique/leamas.git` |
| Leamas HEAD at entry | `2b8587fa8d6feee28bcbe6223ac9e70102d22acf` (= LEAMAS_REVIEWED_HEAD), branch `main` |
| Leamas worktree / stashes | clean, empty `git status --porcelain`, no stashes, no protected worktree touched |
| Leamas write access from this sandbox | **READ-ONLY** — every write denied (`Operation not permitted`, including `.git/index.lock`) |
| Leamas local HEAD vs upstream `main` | identical |
| ClineMM path / origin | `~/Projects/SPbNIX/clinemm` / `git@github.com:s1onique/clinemm.git` |
| ClineMM HEAD at entry | `960f614e8040480c98b7ff32a49966bb6805c885`, branch `main`, 2 unpushed commits above `origin/main` (both unrelated) |
| ClineMM `origin/main` at entry | `550fb7d60587c5d414108b71f093846c5659c268` |
| ClineMM entry worktree | one modified file: `factory/scripts/fwl/leamas-provision.lock` (the pin, uncommitted) |
| ClineMM stashes | 15 `protected-stash-*` / `recovery/*` branches present; none read, absorbed or modified |
| Concurrent actor changes | none observed in either repository during this run; both external trees left untouched |

**The previous handoff no longer described the current state.** An authorized actor had
already published the qualified source and both ACT record commits to the upstream
remote while the parent ACT still recorded the push as impossible. That work was
verified and reused (W2); it was not repeated and not re-pushed.

---

## W1 — Delivery receipt conservation

All ten recovered implementation files were re-hashed **at `QUALIFIED_SOURCE`** and match
the predecessor inventory in
`.factory/acts/ACT-CLINEMM-FWL-CANONICAL-ACT-PATH-01/qualification.txt` exactly (10/10).
They are also unchanged from `9e02797` to the reviewed HEAD (`0` diff lines under
`cmd/leamas` and `internal/ledger`). Full digests: `conservation-w1.txt`.

Identities recorded **separately** as required:

| Role | Commit |
| --- | --- |
| Qualified implementation (subject) | `9e02797aee4c2f3d39ac63c318e5c9778024f4f1` |
| Qualification evidence publication | `d7d73580ec4a1110d24ce7cd6cf5d8921499b39b` |
| Close report publication | `2b8587fa8d6feee28bcbe6223ac9e70102d22acf` |

The qualified source commit was **not** changed.

### Documentation findings — both still present, both repaired as a bounded patch

`git diff --check 534d140..2b8587f` reports exactly two findings, both
`new blank line at EOF` — one per document — plus the ACT document's displaced W2
sentence (`… at the subject` in W2, its completion stranded after the terminal verdict).

Because the shared Leamas checkout is read-only to this process, the correction was
prepared in an **isolated clone** and exported as `docfix-w1.patch`
(sha256 `c8367739e5714b0859da98aa8b6633bf616d1c55cc22f999eccca5a036b94a5e`):

- correction commit in the isolated clone: `d369b6ab59cc1dbfcd39782c05228cc78eb97479`
- parent: the published tip `2b8587fa8d6feee28bcbe6223ac9e70102d22acf` → one-commit fast-forward
- scope: 2 documentation files, `1 insertion(+), 5 deletions(-)`; no implementation, no ledger, no projection
- `git diff --check 534d140..HEAD` **clean (exit 0)** in the isolated clone
- `git apply --check` against a genuine upstream clone: **OK**

The shared checkout was restored byte-identically to HEAD (verified by SHA-256 of both
files against their HEAD blobs) and is clean. **The correction is NOT committed and NOT
published** — committing it needs an authorized Leamas writer, which is not available in
this sandbox. See the remaining blockers.

No repository-wide qualification is claimed. The parent ACT's closure and execution
failures are retained unchanged under FWL-15.

---

## W2 — Authorized upstream publication

**No publication was required. Publication was already done, by an authorized actor.**

Availability was established against the *actual* CI retrieval mechanism, not against a
local object, a local branch or a stale remote-tracking ref:

```text
$ git ls-remote https://github.com/s1onique/leamas.git refs/heads/main
2b8587fa8d6feee28bcbe6223ac9e70102d22acf	refs/heads/main
```

No `insteadOf` URL rewrite is configured, so this is GitHub itself.

**Separate remote-clone witness** (`LEAMAS_SOURCE_DIR` deliberately NOT used):

```text
$ git clone --quiet https://github.com/s1onique/leamas.git /tmp/w2-witness-leamas   -> exit 0
git cat-file -t 9e02797aee4c2f3d39ac63c318e5c9778024f4f1                            -> commit
9e02797 is an ancestor of origin/main                                              -> YES
```

**Outgoing inventory** of the publication that carried the qualified source, relative to
the parent ACT entry HEAD `534d140`: exactly **three** commits, all inside the parent ACT
approved scope —
`9e02797` (implementation), `d7d7358` (ACT document), `2b8587f` (close report).
No unrelated deliverable was part of it. The upstream tip is 41 commits above the superseded
pin `6af59a5`; 38 of those are earlier, already-published ACTs, disclosed in
`publication-w2.txt` and not attributable to this delivery.

This run performed **no** push, no force-push, no history rewrite, no branch-protection
change and no authentication-configuration change. No alternative credentials were sought.

---

## W3 — Durable ClineMM provisioning pin

The advancement already existed uncommitted in the worktree
(`6af59a5` → `9e02797` on both `LEAMAS_SOURCE_COMMIT` and `LEAMAS_EXPECTED_COMMIT`). It was
verified against the actual provisioning script contract (all four assignments required by
`provision-leamas.sh`, and the executable's own `--version` must contain both the expected
commit and `version: <LEAMAS_VERSION>`), then committed through the authorized ClineMM
writer as **exactly one file**:

| Item | Value |
| --- | --- |
| Pin commit | `85c9622a743587a8d5a9a866965512d2bc535506` |
| Scope | `factory/scripts/fwl/leamas-provision.lock` — 1 file, 12 insertions(+), 8 deletions(-) |
| Consumer tree | `30c6b32ff6fa5a4a334426fb79cff0c130cf00d6` |
| Pin blob at that commit | `9f4c45ea7e58336ff92f8122b9109dc8434feb06` |
| Pin file SHA-256 | `73846e388dcde166c2f63166141e28fb9e07b7ccfa5877b2a290efcebbf50935` |
| Paths under `.leamas/` in that commit | 0 |

The pin was committed only **after** upstream retrievability was established (W2), so no
CI could consume an unresolvable pin. Nothing else was staged: no unrelated tracked file,
no untracked file, no broad `git add -A`. The two pre-existing unpushed commits in the
consumer were left exactly as they were.

**Durable ≠ published.** `origin/main` remains `550fb7d`. Consumer publication requires its
own authorization and was not inferred from the Leamas state; push authority was not
delegated and no credential exists here.

---

## W4 — The actual provisioned executable

The supported mechanism was executed along the **normal upstream clone path** from a
disposable consumer checkout at the pin commit, with `LEAMAS_SOURCE_DIR` explicitly unset:

```text
env -u LEAMAS_SOURCE_DIR factory/scripts/fwl/provision-leamas.sh --install-dir /tmp/w4-bin
```

| Field | Value |
| --- | --- |
| Consumer source HEAD | `85c9622a743587a8d5a9a866965512d2bc535506` |
| Committed pin consumed | `LEAMAS_SOURCE_COMMIT` / `LEAMAS_EXPECTED_COMMIT` = `9e02797aee4c2f3d39ac63c318e5c9778024f4f1` |
| Executable absolute path | `/tmp/w4-bin/leamas` (`/private/tmp/w4-bin/leamas`) |
| Executable SHA-256 | `2f2ec7cd9a6da1e94a96d50e2f520b065e49fed288531c1c36912ebc8c47b505` |
| Byte size | `20292050` |
| Reported version / commit | `0.1.0` (declared_version `dev`) / `9e02797aee4c2f3d39ac63c318e5c9778024f4f1` |
| Build command | `GOOS=darwin GOARCH=arm64 CGO_ENABLED=0 go build -trimpath -ldflags "-X …/internal/version.Version=0.1.0" -o <target> ./cmd/leamas` |
| Toolchain | `go1.26.6 darwin/arm64` (host); CI uses `setup-go@v5` `1.25.0` on `ubuntu-latest` (linux/amd64) |

### Build identity distinction — explained, not asserted

The parent ACT correctly recorded that its **local installation** and its **offline
provisioned** executables had different SHA-256 identities. They are different for two
distinct reasons, and neither is a defect:

| Artifact | SHA-256 | Bytes | Why |
| --- | --- | --- | --- |
| This run, upstream clone | `2f2ec7cd…b505` | 20292050 | `provision-leamas.sh` contract |
| Parent ACT, offline `LEAMAS_SOURCE_DIR` | `2f2ec7cd…b505` | 20292050 | **byte-identical to this run** |
| Parent ACT, `make install BINDIR=…` | `5fc069fb…9f9b` | 20292274 | different recipe: stamps a developer version `0.1.0+dev.<commit>.<wall-clock build time>` |
| Host `/usr/local/bin/leamas` (commit `2b8587f`) | `9daee00f…9ec6` | 20292274 | developer build, **not used for any qualification** |

The provisioning recipe pins `version.Version=0.1.0` and takes `build_time` from the **VCS
commit timestamp**, and it builds with `-trimpath` and `CGO_ENABLED=0`. That makes it
reproducible, so the offline-source path and the upstream-clone path produce **identical
bytes** (`cmp` verified). The `make install` developer recipe embeds the wall-clock build
time, which is not reproducible. A CI (linux/amd64, Go 1.25) artifact will have a **different**
SHA-256 again — platform and toolchain differ. The reproducibility anchor is the source
identity reported by the executable, which every consumer check below re-reads.

Full transcript: `provisioning-w4.txt`. (One benign `go: writing stat cache …
operation not permitted` warning appeared; the build still succeeded and the artifact was
verified.)

---

## W5 — Consumer qualification matrix

Executed in a **freshly cloned** consumer checkout at the pin commit, in the canonical ACT
layout, using **only** the recorded executable: `/tmp/w4-bin/leamas` was prepended to `PATH`
so that even the helper scripts that resolve `leamas` from `PATH` (the projection drift gate)
use it, and not the unrelated host binary. The matrix transcript re-reads
`command -v leamas`, its SHA-256, and the version output at capture time.

| # | Check | Expected | Result |
| --- | --- | --- | --- |
| V01 | Canonical repository validates successfully | PASS | **PASS** (`ledger validation PASSED`, exit 0) |
| V02 | Empty forbidden `factory/acts` directory rejected | FAIL `non_canonical_act_directory` | **PASS** (exit 1, exact diagnostic) |
| V03 | Removal of the empty forbidden directory restores success | PASS | **PASS** (exit 0) |
| V04 | Validation from a repository subdirectory, valid state | PASS | **PASS** (exit 0) |
| V05 | Validation from a repository subdirectory rejects the forbidden directory | FAIL | **PASS** (exit 1) |
| V06 | Generated board conservation | no drift | **PASS** (`OK: generated board matches the canonical ledger`) |
| V07 | Canonical record file set and bytes unchanged across validation | unchanged | **PASS** (765 files, aggregate digest identical) |
| V08 | The selected executable reports the exact pinned source identity | `9e02797…` | **PASS** (`commit: 9e02797aee4c2f3d39ac63c318e5c9778024f4f1`) |

The recorded diagnostic for V02/V05 is exactly:

```text
factory/acts: non_canonical_act_directory: forbidden ACT path "factory/acts" is present as
a directory; canonical ACT path is ".factory/acts": migrate the ACT documents to the
canonical directory and remove the forbidden path
```

The consumer's ACT files were **not** mutated to recreate already-accepted historical
migration witnesses; the matrix used a disposable clone throughout, which was left clean.
Transcript: `matrix-w5.txt`. The accepted predecessor migration evidence is preserved
unchanged.

---

## W6 — Canonical manifest authority

**Classification: HISTORICAL SNAPSHOT MANIFEST, not a continuously maintained integrity
authority.** No regeneration, no reconciliation, no repair.

| Question | Answer |
| --- | --- |
| Manifest publication revision | `9267f7dc1` — `ACT-CLINEMM-FWL-CUTOVER-AND-OPERATIONAL-INTEGRATION-01` (install the Factory Work Ledger) |
| Has it been updated since? | **No.** Zero commits touch it after `9267f7dc1`; its SHA-256 at `9267f7dc1` and at HEAD are the same (`6f64b522…17b9`) |
| Declared subject (its own header) | source head `e196d0e6…d6d6`, producer head `a549b78e…7267`, consumer (Leamas) head `07a872ff…9bff` |
| Intended authority | the enforcement surface states verbatim: it *is FROZEN INSTALLATION EVIDENCE*, *NOT regenerated after every ledger mutation*, *NOT a second mutable checksum database*, and there is *NO runtime comparison of legitimately mutable records against frozen installation checksums* |
| Does it pass against its own subject? | **Yes — 0 mismatches at `9267f7dc1`** |
| Exact mismatched records at HEAD | 10 (1 evidence receipt + 9 `EPIC-CLINEMM-FACTORY-INFRASTRUCTURE` items) |
| What changed them | legitimate native ledger mutations under other ACTs on 2026-11-29: `FWL-AUTHORITATIVE-CUTOVER-01` (`d353fffb2`, `e21509264`, `cd63509b5`) and `FWL-OPERATIONAL-DOGFOOD-01` (`28a44ce62`) |
| Does the mismatch already exist in the consumer entry subject? | **Yes.** At `550fb7d` the mismatch count is 10 and the mismatched set is **identical** to HEAD |
| Does the new provisioning path change an affected record? | **No.** The pin commit changes 0 paths under `.leamas/` |

Because the manifest is **historical**, it is qualified against its own original subject
(where it passes completely) rather than against the live mutable ledger. The 10 findings
are expected drift of a frozen snapshot and are **not** an integrity blocker for this
delivery. Nothing was regenerated, and no unrelated canonical record was repaired.
Evidence: `manifest-w6.txt`.

---

## W7 — Actual CI provisioning

The existing consumer job was inspected and is unchanged.

| Field | Value |
| --- | --- |
| Workflow / job | `.github/workflows/quality-floor.yml` → `ledger-authority` ("Factory Work Ledger Authority Gates") |
| Triggers | `push` → `main`; `pull_request` → `main` |
| Does it read the committed pin? | Yes — `factory/scripts/fwl/provision-leamas.sh` sources `factory/scripts/fwl/leamas-provision.lock` |

**An actual remote execution receipt exists — for the previous pin.**

| Field | Value |
| --- | --- |
| Run | `46534116429` — https://github.com/s1onique/clinemm/actions/runs/46534116429 |
| Consumer commit | `550fb7d60587c5d414108b71f093846c5659c268` (= `origin/main`) |
| Ledger-authority job | id `142255420198`, conclusion **success**, all 11 steps green including *Provision the qualified Leamas executable from pinned source* and Gates 1–5 |
| Pin that run provisioned | `6af59a597d35a8142103fd4d7da6542c7e8e2875` — the **previous** pin, not this delivery's qualified source |
| Unrelated failing job in the same run | `Coverage Ratchet (Vitest)` → failure (not this delivery); `Validator Unit Tests (Leamas-independent)` → success |

**Disposition: `CI_NOT_EXECUTED` for the qualified pin.**

No receipt exists for a consumer revision carrying `9e02797`, because that revision is
`85c9622`, which is committed locally and **not published**. Push authority was not
delegated; credentials are unavailable (`git ls-remote git@github.com:s1onique/clinemm.git`
→ `Permission denied (publickey)`; `gh auth status` → token invalid). No workflow definition
was modified to manufacture a passing receipt, and no local simulation is presented as a
remote receipt. Bounded corroboration (explicitly **not** a substitute) is recorded in
`ci-w7.txt`.

---

## W8 — Conserved source-hardening follow-ups

Six review findings against the existing Kurchatov authority preflight are recorded as
**OPEN, bounded source-qualification follow-ups** — not absorbed, not baselined, not
presented as resolved, and not authorization for a new validator architecture:

1. knowledge locator containment through symlinks;
2. current accepted-item authority conservation across byte-identical evidence relocation;
3. explicit stale-revision refusal for repoint operations;
4. active forbidden-locator creation through native mutations;
5. repository-root resolution consistency with current authority consumers;
6. dedicated forbidden regular-file and archived-reference witnesses where missing.

A cheap supplementary probe (beyond the mandatory matrix) confirmed with the **same
recorded executable** that a forbidden **regular file** and a **dangling symlink** are also
rejected, and that a lookalike name (`factory/acts-not`) is accepted — `hardening-probe-w8.txt`,
P1–P4. That partly covers finding 6 (behaviour confirmed; dedicated tests still missing) and
finding 5 (delivery-relevant consistency witnessed). **No newly reproduced defect invalidates
the narrow delivery contract, so no counterexample report is required.** This delivery was not
expanded into general filesystem-security work. Details: `hardening-w8.txt`.

---

## W9 — Terminal reconciliation

Both repositories were re-verified at the end of the run, and unrelated concurrent work was
preserved.

| Identity | Value |
| --- | --- |
| Leamas implementation (qualified source) | `9e02797aee4c2f3d39ac63c318e5c9778024f4f1` |
| Leamas source-publication tip (upstream `main`) | `2b8587fa8d6feee28bcbe6223ac9e70102d22acf` |
| Leamas local HEAD (unchanged, clean) | `2b8587fa8d6feee28bcbe6223ac9e70102d22acf` |
| Upstream availability witness | separate `https://github.com/s1onique/leamas.git` clone; qualified source present and an ancestor of `origin/main` |
| Pending Leamas documentation correction | `d369b6ab59cc1dbfcd39782c05228cc78eb97479` in an isolated clone; exported as `docfix-w1.patch` |
| ClineMM pin commit | `85c9622a743587a8d5a9a866965512d2bc535506` |
| ClineMM consumer tree at the pin | `30c6b32ff6fa5a4a334426fb79cff0c130cf00d6` |
| Provisioned executable | `/tmp/w4-bin/leamas`, `2f2ec7cd9a6da1e94a96d50e2f520b065e49fed288531c1c36912ebc8c47b505`, 20292050 bytes |
| Consumer validation matrix | V01–V08 **all PASS** with that exact executable |
| Canonical manifest disposition | historical snapshot; correct at `9267f7dc1`; 10 pre-existing drifts at the entry subject and at HEAD; no action |
| Remote CI disposition | job green at `550fb7d` with the previous pin; `CI_NOT_EXECUTED` for the qualified pin |

Repository range digests are recorded **separately**, repository by repository:

| Repository | Range | Digest |
| --- | --- | --- |
| Leamas — publication that carried the qualified source | `534d140..2b8587f` | `effa13203abcee7321446bc4a57beca6e16d1e338c78ac7949d2f3763528add4` (SHA-256 over the sorted list of the 3 commit ids) |
| Leamas — pending documentation correction | `2b8587f..d369b6a` (isolated clone) | `d369b6ab59cc1dbfcd39782c05228cc78eb97479` |
| ClineMM — this delivery's pin commit | `550fb7d..85c9622` | `85c9622a743587a8d5a9a866965512d2bc535506` (the other two commits in that range are pre-existing and unrelated) |

The amendment's terminal disposition is recorded here. **No unrelated FWL engineering
obligation was automatically accepted**, promoted or closed by this run.

---

## Acceptance criteria

| ID | Criterion | Status | Evidence |
| --- | --- | --- | --- |
| D01 | Qualified implementation conserved | **MET** | 10/10 SHA-256 match at `9e02797`; unchanged at HEAD — `conservation-w1.txt` |
| D02 | Publication scope reviewed and authorized | **MET** | 3-commit outgoing inventory, all inside the parent ACT scope; no unrelated deliverable — `publication-w2.txt` |
| D03 | Qualified source remotely retrievable | **MET** | `ls-remote` + separate clone: `9e02797` present and an ancestor of upstream `main` — `publication-w2.txt` |
| D04 | ClineMM pin durably committed | **MET** | `85c9622`, exactly one file, verified against the provisioning contract — `consumer-w3.txt` |
| D05 | Normal remote provisioning selects the qualified implementation | **MET** | upstream-clone provisioning with `LEAMAS_SOURCE_DIR` unset produced an executable reporting `9e02797` — `provisioning-w4.txt` |
| D06 | Consumer matrix passes using the exact provisioned executable | **MET** | V01–V08 all PASS with `2f2ec7cd…b505`, re-verified as the only `leamas` on `PATH` — `matrix-w5.txt` |
| D07 | Canonical records and generated board conserved | **MET** | 765 records, aggregate digest identical before/after; drift gate `OK` — `matrix-w5.txt` |
| D08 | Manifest authority and discrepancies accurately classified | **MET** | historical snapshot, correct at `9267f7dc1`, identical 10-record drift at the entry subject and HEAD — `manifest-w6.txt` |
| D09 | Actual remote CI provisioning and ledger-authority qualification pass | **NOT MET** | job is green at `550fb7d` with the **previous** pin; the qualified-pin revision is unpushable here → `CI_NOT_EXECUTED` — `ci-w7.txt` |
| D10 | Existing migration evidence and concurrent work preserved | **MET** | migration evidence untouched; shared Leamas checkout byte-identical and clean; consumer's two unrelated commits and 15 protected stashes untouched |
| D11 | No unauthorized repository mutation or publication | **MET** | no push, no force-push, no history rewrite, no auth or branch-protection change, no broad staging, no direct canonical JSON edit |

Nine of eleven criteria are met. **D09 is the single blocker**, and it is a publication
boundary, not a correctness defect.

---

## Remaining blockers

1. **D09 — no remote CI receipt for the qualified pin (blocking the terminal disposition).**
   Needs the consumer revision carrying pin `9e02797` on `origin/main`. Consumer push was not
   authorized for this run and no credential is available here.
2. **Leamas documentation correction is uncommitted.** `docfix-w1.patch` must be applied and
   committed by an authorized Leamas writer, then published. It is a one-commit fast-forward
   on `2b8587f`. This is a record-quality item; it does not block D01–D08.
3. **W8 findings F1–F4 remain open** as upstream source-qualification follow-ups.

No active *integrity* blocker remains inside the delivery scope: the 10 manifest findings are
the expected drift of a frozen historical snapshot (W6), and the ledger validation and the
projection drift gate are both green with the qualified executable.

---

## Minimum next action

Publish the consumer pin commit, then read the resulting `quality-floor` /
`ledger-authority` job:

```bash
# 1. authorized ClineMM writer, on the branch containing 85c9622
#    (origin/main is 550fb7d; this is a fast-forward of 3 commits, 2 of them pre-existing
#     and unrelated -- the publication scope must be approved for that whole range)
git push origin main

# 2. then, with no further code change, read the receipt
curl -s 'https://api.github.com/repos/s1onique/clinemm/actions/workflows/quality-floor.yml/runs?per_page=1' \
  | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['id'],r['head_sha'])"
```

If that job is green, D09 closes and the parent ACT becomes `CLOSED_CLEAN`. The Leamas
documentation patch can be applied independently at any time:

```bash
git am --3way docfix-w1.patch      # from the published Leamas tip 2b8587f
```

---

## Evidence index

| File | Contents |
| --- | --- |
| `conservation-w1.txt` | ten-file SHA-256 inventory at `9e02797`, `diff --check` findings, correction scope, checkout conservation proof |
| `docfix-w1.patch` | the applicable bounded documentation-only correction (sha256 `c8367739…b94a5e`) |
| `publication-w2.txt` | `ls-remote` probe, separate-clone availability witness, outgoing inventory, fast-forward eligibility |
| `consumer-w3.txt` | repository identities, entry state, pin contract, pin commit and consumer tree identities |
| `provisioning-w4.txt` | upstream-clone provisioning transcript, executable identity, build identity distinction |
| `matrix-w5.txt` | the V01–V08 consumer matrix with the recorded executable |
| `manifest-w6.txt` | manifest authority classification and the 10-record discrepancy inventory |
| `ci-w7.txt` | workflow/job identity, the actual remote receipt, credential-unavailability witnesses, disposition |
| `hardening-w8.txt` | the six conserved source-hardening follow-ups |
| `hardening-probe-w8.txt` | supplementary path-kind probe P1–P4 |

**One informational whitespace finding, disclosed rather than hidden.**
`git diff --check 960f614e8..HEAD` reports three findings, all inside
`docfix-w1.patch` itself (lines 31, 34, 36). They are the patch's own context lines
for empty document lines: a patch that carries an unchanged blank line necessarily
contains a line consisting of a single space. Removing those spaces would corrupt the
patch and destroy its applicability. The patch therefore stays byte-exact
(sha256 `c8367739…b94a5e`) and is verified with `git apply --check`. The documents it
corrects are themselves verified clean: `git diff --check 534d140..HEAD` exits 0 in the
isolated clone that carries the applied correction. No delivered document has trailing
whitespace or a blank line at EOF.

## Constraints observed

No repetition of the ClineMM filesystem migration. No production ClineMM source change.
No unrelated Leamas implementation change. No direct canonical JSON editing. No force-push.
No history rewriting. No authentication bypass. No branch-protection bypass. No elevated
installation privileges. No automatic acceptance promotion. No broad repository staging.
Isolated qualification checkouts. Local bounded commits through authorized writers only.
`make factorize`, `make gate-dupcode` and `make gate` were **NOT** run.
