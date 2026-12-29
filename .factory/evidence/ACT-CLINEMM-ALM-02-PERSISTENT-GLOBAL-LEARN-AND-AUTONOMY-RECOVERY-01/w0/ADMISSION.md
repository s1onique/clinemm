# W0 — admission record — ALM-02

ACT: `ACT-CLINEMM-ALM-02-PERSISTENT-GLOBAL-LEARN-AND-AUTONOMY-RECOVERY-01`
Short ID: `ALM-02` · Date: 2026-12-30
Authorisation: GO — implementation-first, bounded usability and autonomy recovery.

## Admitted checkout (`/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`)

| Fact | Value |
| --- | --- |
| `ENTRY_HEAD` | `a8e2032c7e1d8456515883d69c6ba7bf7d37b461` |
| `ENTRY_TREE` | `fc1cc1c7140fe9b426a657f9a8af70f42f641485` |
| Branch | `main` |
| Tracked dirt (`git status --porcelain --untracked-files=no`) | none (0 lines) |
| Untracked | none |
| Stashes (preserved, untouched) | `stash@{0}: On main: daf01-wip`, `stash@{1}: WIP on main: b2bf0c6c1 …` |
| Worktrees | canonical `clinemm @ a8e2032c7 [main]` plus 15 foreign worktrees under `/private/tmp/*` (several prunable) — none created, switched, pruned or touched |
| Active Git operations | none (no `MERGE_HEAD` / `REBASE*` / `CHERRY_PICK_HEAD` / `BISECT_*` in `.git`) |
| Installed artefact reported by screenshot | `4.1.26-a8e2032c7-local-unqualified-a8e2032c7` — observation candidate only, `INSTALLED_ARTIFACT=UNBOUND` |

No push, reset, prune, stash pop or branch switch was performed.

## Frozen corpus (conserved; `CORPUS_DELTA=NONE`)

| Corpus anchor | Declared SHA-256 | Observed |
| --- | --- | --- |
| 108-row ledger `.factory/evidence/ACT-CLINEMM-AA-05-34-C2-READINESS-DELIVERY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01/w0/frozen-AA05-34-workload-ledger-108.json` | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` | matches byte-identically |
| same ledger, second admitted copy `.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json` | `bfe3fb99…77fad` | matches byte-identically |
| 103-row prefix digest `ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d` | declared in AA-05-34 evidence documents | referenced, not copied or reconstructed; prefix file is not a separate admitted file, absence conserved |

No corpus row was added, removed or edited by this ACT. Historical screenshots
are observation candidates only and are not corpus additions.

## Predecessor ALM-01 evidence inventory (actual Git blobs)

| Predecessor | Evidence directory | Files | Seal readback |
| --- | --- | --- | --- |
| ALM-01 (scoped approval learning + shadow evidence) | `.factory/evidence/ACT-CLINEMM-ALM-01-SCOPED-APPROVAL-LEARNING-AND-SHADOW-EVIDENCE-01` | 4 | present |
| ALM-01-C1 | `.factory/evidence/ACT-CLINEMM-ALM-01-C1-SANDBOX-CAPABILITY-LEARNING-AND-EXECUTABLE-CLOSURE-01` | 45 | `shasum -a 256 -c SHA256SUMS` → see w0/c1-seal.readback.txt |
| ALM-01-C2 | `.factory/evidence/ACT-CLINEMM-ALM-01-C2-EXACT-RECEIVING-CAPABILITY-AND-INFORMED-CONSENT-CLOSURE-01` | 24 | `shasum -a 256 -c SHA256SUMS` → see w0/c2-seal.readback.txt |
| ALM-01-C3 | `.factory/evidence/ACT-CLINEMM-ALM-01-C3-W3B-EXECUTABLE-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01` | 23 | `shasum -a 256 -c SHA256SUMS` → see w0/c3-seal.readback.txt |

### Predecessor dispositions preserved (not re-litigated)

* ALM-01-C3 terminal decision **D2** with the single known residual
  `E5.entry.learnStarts` (oracle `false`, observed `true`), 104/105 frozen E
  comparisons; retained independently, not silently declared GREEN.
* ALM-01-C4 not admitted; its D1 is not awaited or claimed here.
* Frozen predecessor models are NOT edited by ALM-02.

### Frozen formal anchors (SHA-256, worktree bytes)

| Anchor | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/alm01c1.learn-admission.dfy` | `1bd1b7a2fae7d8105216cd83543dca931c9d4bb4a2d31317447929053668b8a7` |
| `tools/formal-verification/verification/alm01c2.receiving-consent.dfy` | `efc1cbb431931cd7bddb7b7056d26dcf3e50837b740cecb8d371df52bbdfa550` |
| `tools/formal-verification/verification/alm01c1.correspondence.manifest.json` | `bca609f8dcbaacc4c291f91261fc6b14e773d76c2e4e73c8c240430e196c1870` |
| `tools/formal-verification/verification/alm01c2.correspondence.manifest.json` | `46f16e2ea3b291c86ade03f03c0876269e563c2687a756ae7c3c7151273291ae` |

## Work ledger decomposition (non-cyclic; consumers point at producers)

| Item | Obligation |
| --- | --- |
| `alm02-admission` | W0 admission and predecessor inventory |
| `alm02-global-lifecycle` | W1 RED → bounded persistent global Learn preference → automatic per-task binding/revocation → GREEN + ablations |
| `alm02-receiving-panel` | W2 measured real-seam lifecycle/refusal panel and paired approval-friction panel |
| `alm02-formal` | W3a/W3b ALM-02 successor contract verify/audit + 12/12 semantic mutants |
| `alm02-correspondence` | W3c compiled executable correspondence, frozen manifest, sensitivity controls |
| `alm02-final` | W4 qualification, gates, exact-subject commit and durable seal |

Root is never used to bypass execution admission; no item was prematurely
blocked or attested.
