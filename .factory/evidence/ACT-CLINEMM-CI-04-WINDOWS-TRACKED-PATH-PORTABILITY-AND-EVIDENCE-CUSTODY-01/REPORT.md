# ACT-CLINEMM-CI-04-WINDOWS-TRACKED-PATH-PORTABILITY-AND-EVIDENCE-CUSTODY-01

Disposition: **D1 CI04_WINDOWS_TRACKED_PATH_SOURCE_QUALIFIED** (source-qualified;
actual hosted Windows checkout NOT_EXECUTED — operator witness pending).

## Admission

- Canonical local checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- origin: `git@github.com:s1onique/clinemm.git`; branch `main`
- ENTRY_HEAD: `90846d01e6459bfcfc57814476c9ad2849c7af32`
- ENTRY_TREE: `b47290209a4c48210bad8ae6e7bb44f6e257546a`
- Clean tracked and staged state (`git status --porcelain` empty); no active
  rebase/merge/cherry-pick/revert/bisect. Preserved two protected stashes and
  the registered prunable foreign worktrees. No reset/rebase/fetch performed.

Historical hosted RED: ext-vscode-test-e2e #1249, run 50644303555,
commit `0e59d0c333a4dc7adc27508b9bb779acb988f77c`, Windows job 156271562856 —
actions/checkout failed with Git exit 128 before Bun/E2E.

## Exact path inventory and offending identities

Full NUL-safe tree inventory of ENTRY_HEAD (`git ls-tree -r -t -z --full-tree`):
26774 entries. 11 invalid-component entries belonging to ONE tracked evidence
file (`receipts/w0-offending-entries.txt` lists the 7 distinct entries):

Leaf blob `741259e68b1d92035c992c446fca2b686292432e`, mode 100644, 1681 bytes,
SHA-256 `f189c7018b24619d318632a94168b07aadc139cc91075171376d4790d676a088`.
Introduced by historical commit `df466d71b7a4b99359240999130320e2422f56dd`
("chore(observation-capacity): add the admissible chained-condition manifest artifact").
Ownership: ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01 evidence —
the "admissible-artifact witness for the CHAINED verification condition" of the
ledger item `evidence-receipts` (a closed/accepted item; not load-bearing now).

Invalid Windows components (two directory components, not leaf fragments):
- `load-bearing-witnesses-successor.txt|exists:.factory`  (pipe 0x7c, colon 0x3a)
- `canonical-typecheck-successor.txt|exists:.factory`     (pipe 0x7c, colon 0x3a)

## Relocation (byte-preserving)

- OLD_PATH: (the nested malformed leaf above)
- NEW_PATH: `.factory/evidence/ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01/chained-condition-witness-successor.txt`
- mode 100644, blob OID unchanged `741259e68b1d92035c992c446fca2b686292432e`,
  1681 bytes, SHA-256 unchanged. `git hash-object -w` of the new file equals the
  original blob OID; `git rm` (literal pathspec) + `git add` produced an R100
  rename. Mapping in `receipts/w1-blob-mapping.txt`.

## Custody / consumers

- The affected evidence directory has NO SHA256SUMS manifest (verified before the
  change); no frozen evidence checksum manifest was rewritten.
- Consumers found were: harness-parity inventory projections
  (`factory/inventories/harness-parity/leaves/*.tsv`), which are pinned to
  historical commit identities (`pins.json` / `source-inventory.json`) and are
  NOT regenerated from the live tree — unchanged and still accurate for their
  pinned commits; and TWL recon prose documents (historical records, preserved
  verbatim). The ledger does not literally reference the malformed path.
- No current consumer required the old inaccessible path; custody conserved.

## Detector (conservative lexical portability policy)

Added to the existing repository-hygiene gate:
`factory/scripts/repository-hygiene.ts` (`findNonPortableTrackedPaths`,
`componentPortabilityReasons`, `escapeTrackedPathForDiagnostic`,
`formatNonPortableTrackedPathViolations`) wired into
`factory/scripts/check-repository-hygiene.ts`, which now inventories BOTH the
committed HEAD tree (`git ls-tree -r -t -z --full-tree HEAD`) and the index
(`git ls-files -z`) and fails if either is non-portable.

Declared lexical contract: reject ASCII controls 1-31, `< > : " \ | ? *`;
trailing period/space; reserved device stems (CON PRN AUX NUL COM1-9 LPT1-9 and
superscript 1-3 variants) with/without extension; unrepresentable name bytes;
component > 255 bytes; repository-relative path > 240 bytes (documented policy,
not a Win32 law); case-insensitive component/path collisions incl.
directory-vs-file (JS simple lower-casing — documented limitation, not a full
Unicode case fold). Preserves dot-prefixed files, interior spaces, valid UTF-8
Unicode and the `/` separator. This is a conservative lexical approximation, NOT
a Windows checkout witness.

## Executed qualification (bound to SUBJECT)

- RED (on defective ENTRY/HEAD tree, before the fix commit):
  `bun factory/scripts/check-repository-hygiene.ts` → exit 1, 7 tracked paths
  reported with literal path identity and reasons (reserved-character 0x3a,
  0x7c, path-too-long) — `receipts/w3-red-cli.txt`.
- GREEN (after SUBJECT commit): exit 0 —
  `repository-root hygiene gate PASS: 23391 tracked paths, 0 ephemeral root
  fixtures, 0 non-portable tracked paths (committed tree blobs=23390, tree
  entries=26775)` — `receipts/w3-green-cli.txt`.
- repository-hygiene unit tests: 22 pass / 0 fail — `receipts/w3-repository-hygiene-test.txt`.
- factory scripts typecheck: exit 0 — `receipts/w3-factory-typecheck.txt`.
- extension-typecheck host gate (`cd apps/vscode && bun run check-types`): exit 0
  — `receipts/w3-extension-typecheck.txt`.
- Actual Windows checkout: NOT_EXECUTED (macOS host). Hosted/repaired Windows
  qualification is pending an operator fresh run.

## Source identities

- SUBJECT_HEAD: `b2463863ed6e8ecf116ee0984bccc09e7b45662c`
- SUBJECT_TREE: `81da397884e6377a595e37e33fb6c057bbec4913`

Unrelated prior CI-03-C1 P1 (separate narrow commits, not part of this subject):
source `1410f9e23dac0a955cdbc0a58c753a389bf02db0`, evidence
`0344be0fc9a45eb0d8fa1b092bc79a5c8204f3b5`.

## Remaining operator witness

Fresh hosted run on the repaired source (SUBJECT) for the Windows job of
ext-vscode-test-e2e; the historical run #1249's original SHA is not rerun.
