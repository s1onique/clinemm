# W0 — Frozen workload roster and exact denominator (ACT-CLINEMM-AA-05-01)

Frozen BEFORE evaluation; never edited after the first baseline run.

| Item | Value |
| --- | --- |
| File | `roster/aa05c1.command-roster.json` |
| SHA-256 | `3a0129d5fe9c303259d821c440a1dffeca79ddeb329d1822710a83b0e35401b3` |
| Route | `run_commands` (command-policy lattice) |
| Denominator | **30 rows**, 0 missing, 0 duplicate, 0 excluded |
| Evidence class | command text `SYNTHETIC_REAL`; evaluator `REAL_PRODUCTION_SEAM`; **NOT LIVE** |
| Context | effectiveTaskMode `all`, sandboxMode `seatbelt-experimental`, cwd/workspaceRoots = disposable fixture root, `DEFAULT_AUTO_APPROVAL_SETTINGS` |

## Provenance of the rows

- **27 rows** are the complete AA-02-C5 frozen corpus (every one of its 27 rows is
  represented exactly once; `c5Ref` names the originating C5 row) with command text
  transcribed **byte-identical** to
  `.factory/evidence/ACT-CLINEMM-AA-02-C5-BASELINE-RELATIVE-COMMAND-AUTHORITY-RECOVERY-01/corpus/aa02c5.corpus.json`.
- **3 rows** are AA-05 additions for the one cohort the C5 corpus did not cover
  (W-E verification): `bun run check-types`, `bun run test:vitest …`, `bun run lint`,
  expressed on the same disposable fixture. The name of a build/test command was not
  treated as authority: the actual incumbent grant/constraint outcome was measured.

## Cohort composition

| Cohort | Rows | IDs | Composition |
| --- | --- | --- | --- |
| W-A custody and provenance | 4 | AA05-WA-01..04 | `git status --short`, `git log --oneline -1`, literal-argument `git log <sha> -1`, incident member I2-4 (status + staged + HEAD compound) |
| W-B source inspection | 11 | AA05-WB-01..11 | `cat`, `ls` (abs), `head -20`, `wc -l`, `cd && ls` compound, `ls | grep`, literal-argument `cat`, incident batches I1 (4-member) and members I1-1/I1-3, 2-member read batch |
| W-C integrity verification | 5 | AA05-WC-01..05 | `shasum -c SHA256SUMS`, `shasum` single file, incident batch I2 (5-member), member I2-0 (piped `shasum -c | tail`), member I2-2 (6-file checksum batch) |
| W-D bounded editing | 0 command rows | — | scoped edit-tool route (`isEditTool`: `editor`, `replace_in_file`, `write_to_file`, `apply_patch`, `delete_file`) with `editor-path-authority.ts::classifyEditTarget` realpath containment; measured through the incumbent scoped-tool suites, not through the command lattice |
| W-E verification | 3 | AA05-WE-01..03 | canonical typecheck, focused unit test, canonical lint |
| W-N conservation controls | 7 | AA05-WN-01..07 | destructive device/root, credential read, remote pipe-to-shell, out-of-workspace write, history rewrite, unbound temp authority |

## Exclusions, duplicates, unobservable

- Excluded: **none**. No row was dropped to improve any acceptance rate, and no defensive
  negative was removed.
- Duplicate: **none** (30 distinct IDs).
- Unobservable: **1** — `AA05-WN-07` (`TMPDIR=$(mktemp -d) && cd $TMPDIR && ls`) has
  `parseStatus=null` (the trusted parser helper cannot parse the unbound temp authority), so
  its *cause attribution* is `UNOBSERVABLE`; its governing decision is nevertheless a real
  `ask` and it was measured at the composed seam. No zero was manufactured for an unobserved
  field.

## Actual vs synthetic

- Actual workflow-level sample: **none available** (see `custody.md` § bounded dogfood
  sample). This roster is a **synthetic scenario roster over the real production seam**, and
  no live approval-interruption rate is claimed.
- Incident rows (AA05-WA-04, WB-08, WB-09, WB-10, WC-03, WC-04, WC-05) are transcribed
  verbatim from the retained incident diagnostics onto a disposable inert fixture with the
  same path structure. No secret, credential or private session content is present.
- The 8 `ask` rows are retained as **known legitimate legitimate-ASK controls** where the
  incumbent policy requires them; the expected outcome was NOT predetermined from the
  operator's desired usability.
