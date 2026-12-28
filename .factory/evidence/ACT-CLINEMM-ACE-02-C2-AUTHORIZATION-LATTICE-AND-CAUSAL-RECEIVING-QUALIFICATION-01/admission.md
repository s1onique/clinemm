# ACE-02-C2 W0 — admission and mandatory work allocation

- Authorized root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Branch: `main`; ENTRY_HEAD `5a8f9d63f6ff4a49d5625e062c4029ffc00fb037`,
  ENTRY tree `e180d3e2219875af4ad6401ce43364de4a728df1`.
- Entry status: clean tracked tree (no unexpected tracked dirt).
- Toolchain verified once: Bun 1.4.4 (`/Volumes/UserData/Users/chistyakov/.bun/bin/bun`),
  Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`).
- Parent anchors preserved: ACE-02 admission commit `28c037a6…`, C1 qualifying
  commit `ca2c0d58…`, C1 seal `58ad1b6d…`; C1 source/test hashes untouched by C2.

## Ledger decomposition (native task-work-ledger operations)

Children proposed under the ACT root and worked one at a time:

| item | completion condition | outcome |
| --- | --- | --- |
| `c2-policy` | Q1/Q2 real RED → minimal GREEN + necessity/restore | attested |
| `c2-receiving` | Q3 causal callback→receiver/fixture + P/N rows + A1/A2 | attested |
| `c2-friction` | F01–F04 paired receipts, strict positive R | attested |
| `c2-formal` | fresh verify + separate audit + ≥10 mutant sites killed + restore | attested |
| `c2-correspondence` | frozen panel, compiled oracle, strict comparator + controls | attested |
| `c2-seal` | committed subject, scoped tests/lint, manifest + committed-byte readback | this item |
| `repository-hygiene` | host-gated receipt on the committed subject | host-verification obligation |
| `extension-typecheck` | host-gated receipt on the committed subject | host-verification obligation |
| `root` | truthful terminal report on all axes | parent |

## Commits

- QUALIFYING commit: `1be2a70a982ed9a7ab64a34c7aabd32e88148a25`
  (tree `ce0b273cd53f69cde817c3ffc163e9832ff658b9`) — Q1/Q2 production repair,
  C2 witnesses, additive formal contract/harness/mutants/checker/oracle-run,
  W1–W3 evidence.
- Evidence-only seal commit: recorded in `w4/w4-qualification.md` and verified by
  committed-byte readback (no qualified code delta).
