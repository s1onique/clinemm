# ACT-CLINEMM-SDT-06-C1-GIT-BOUNDARY-INTEGRITY-AND-MANDATORY-FORMAL-CLOSURE-01

Bounded repair continuation of `ACT-CLINEMM-SDT-06-NATIVE-BOUNDED-GIT-HISTORY-INSPECTION-01`.
Subject surface: the already-committed `inspect_git_history` route
(`apps/vscode/src/sdk/git-history-inspection.ts`).

TERMINAL DISPOSITION: `D2 SDT06_C1_REPAIR_OR_MANDATORY_QUALIFICATION_PARTIAL`.
The four reproduced Git boundary defects are CLOSED on the production seam; the
mandatory executable formal qualification of this ACT (successor model +
executable correspondence harness + oracle rows + isolated negative controls) and
the registered real-Git composition witnesses were NOT delivered.

## Custody

- Repository root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
  (origin `git@github.com:s1onique/clinemm.git`, branch `main`).
- ENTRY_HEAD `0fca3054d990c22556637dc28f7464bb56eab74e` /
  ENTRY_TREE `3756e68c29f0dbf0bb7d7597697e7e644cfe7f22`.
  The predecessor's reported ENTRY `0ede36a6…` is an ancestor of ENTRY_HEAD; the
  SDT-06 implementation arrived in `0fca3054d`.
- Tracked/staged clean at entry. Protected `stash@{0} SEP01-baseline-vscode`
  preserved; foreign worktrees untouched. No fetch/pull/rebase/prune.
- Predecessor SDT-06 produced NO evidence manifest (no
  `.factory/evidence/…SDT-06…` directory existed). That absence is a historical
  fact and is not backfilled.
- Toolchain actually used: git 2.54.0 (`/run/current-system/sw/bin/git`),
  bun 1.4.4 (`~/.bun/bin/bun`), node at `/opt/homebrew/bin/node` (not on PATH),
  dafny 4.11.0 (`/run/current-system/sw/bin/dafny`).
- Conserved SDT-06 model unchanged: `sdt06.bounded-git-history.dfy`
  SHA-256 `a5b0f04eaf43dac588c25539890b6ffbf272d7938f917235f7272e777d2e5222`.

## W0 — RED (reproduced through the incumbent receiving seam)

Disposable temp repositories under `os.tmpdir()` only; inert authority double
that records every path authority was asked about. Focused witness file:
`apps/vscode/src/sdk/sdt06c1.git-boundary-integrity.witness.test.ts`.

- Pre-repair run against the unmodified HEAD source: **9 failed / 4 passed (13),
  exit 1** → `w0/01-pre-repair-red.log`.
- F1 authentic raw bytes: `git hash-object -w` + `git mktree -z` produced a tree
  entry whose pathname is the raw byte sequence `invalid-\xff.txt`; real
  `git diff-tree -r --name-status -z` emits `A\0invalid-\xff.txt\0` (od confirms
  the 0xff octet). The pre-repair default runner decoded stdout with
  `Buffer.concat(chunks).toString("utf8")` and `parseGitNameStatusRecords`
  accepted the substituted `invalid-\uFFFD.txt` spelling, so the authority check
  ran on a DIFFERENT filename.
- F3: `parseGitNameStatusRecords("M\0src/x")` accepted one record with no
  terminal NUL.
- F2: `rev-parse --show-toplevel` equality was the only root check; an external
  `git init --separate-git-dir` metadata store was accepted although the
  authority granted only the worktree root.
- F4: depth-1 local clone — `git log --first-parent --format='%H %T %P'` yields
  no parent while `git cat-file commit HEAD` carries a `parent` header and
  `--is-shallow-repository` is `true`; the kernel derived `parentsComplete` from
  list length.

## W1 — Single bounded repair (one production file)

`apps/vscode/src/sdk/git-history-inspection.ts` only (280 insertions / 39
deletions, SHA-256 `0917a684ca5b31950a75cbeb86d48792acc2038719c479875d3bbdff3a606939`).

- F1/F3 — `GitHistoryExecOutcome.exit.stdout` is now the EXACT retained `Buffer`;
  decoding is the parser's strict job. `decodeStrictUtf8` uses
  `TextDecoder("utf-8", { fatal: true, ignoreBOM: true })` so malformed
  sequences are rejected (never U+FFFD substitution) and a leading U+FEFF is
  preserved. `parseGitCommitHeaders` is byte-oriented (latin1 hex extraction).
  `parseGitNameStatusRecords` takes bytes, requires a terminal NUL unless the
  stream is empty, requires exact `status NUL path NUL` frames, a single-byte
  A/M/D/T status, a non-empty strict-UTF-8 path, and rejects trailing tokens.
  `parseGitHistoryChain` takes a Buffer with strict decode. Byte charging still
  uses the retained byte count (`outcome.stdoutBytes`), never a decoded length.
- F2 — `discoverGitStoragePerimeter(rootAbs, maxDirectoryChars)` performs a
  bounded fs-only metadata discovery INSIDE the authorized root (no Git
  dispatch): it refuses a symlinked `.git`, a `gitdir:` escaping the root, an
  escaping `commondir`, and a symlinked/non-directory `objects` store. The
  observed `--git-dir` / `--git-common-dir` must equal the admitted perimeter.
  `perimeterIntact()` is re-consumed in every `consultStop()` (pre-dispatch and
  post-await), latching `authority_loss` on observed retargeting. An authority
  loss now SUPPRESSES every retained identity, row and counter in `buildResult`.
- F4 — history-mode `parentsComplete = complete && graphComplete`, so a shallow
  display-rewritten `%P` never asserts a real root. `commit` mode still reports
  the exact raw header parent list.
- Unchanged: request schema, four modes, host-owned limits, status vocabulary,
  decision relation, tool binding/publication gate, read class, dogfood/stable
  profile defaults and the `CLINEMM_REPOSITORY_INSPECTION` override.

GREEN: witness suite → **13 passed / 13, exit 0** → `w1/01-post-repair-green.log`.

## W2 — Formal qualification (PARTIAL)

- `dafny verify …/sdt06.bounded-git-history.dfy` → `43 verified, 0 errors`, exit 0
  → `w2/01-parent-model-verify.log`.
- `dafny audit …` → `0 findings`, exit 0 → `w2/02-parent-model-audit.log`.
- dafny 4.11.0.

NOT delivered (mandatory, open): successor model/harness for the F1–F4 deltas,
the executable all-six-family correspondence harness, the frozen oracle rows,
the produced-vs-oracle comparison with self-tests, isolated negative controls
NC1–NC5, and the current mandatory formal/CQ gate disposition for SDT-06 (no
SDT-06 registration exists in the formal gate roster).

## W3 — Host gates executed

- `bun run verify:repository-hygiene` → PASS, 26604 tracked paths, 0 ephemeral
  root fixtures, 0 non-portable tracked paths, exit 0 → `w3/01-repository-hygiene.log`.
- `apps/vscode` `bun run check-types` → exit 0 → `w3/02-extension-typecheck.log`.

NOT delivered: registered real-Git composition witnesses (profile/authority,
ancestry, A/M/D/T, rename, symlink/gitlink, limits, fixed argv/env,
deadline/cancel/overflow and final-envelope witnesses), the inherited
repository-inspection / SDT-01 / SDT-05-C2 regression re-runs and the
dogfood-feature conservation check.

## Limitations

- Native/live extension-host qualification NOT_EXECUTED; economic effect UNMEASURED.
- No hard wall-clock or OS-race proof; only observed identity/authority checks.
- The affected `inspect_git_history` route remains HOLD for operator handoff
  until D1.
- No push, no release, no VSIX, no packaging, no install, no GUI, no Seatbelt
  change, no ledger mutation.

