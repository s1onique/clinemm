# SEAL — evidence-only ledger of this continuation

ACT: `ACT-CLINEMM-STQ-01-C9-C1-ELM-ARTIFACT-RENEWAL-AND-REMAINING-EXECUTABLE-QUALIFICATION-01`

## 1. Documents in this directory

| File | Content |
| --- | --- |
| `W0-ELM-ARTIFACT-REBUILD.md` | Entry custody, compiler/cache re-observation, the exact canonical rebuild command and output, W0 gate result |
| `W1-REMAINING-WITNESSES.md` | Every remaining qualification witness executed on the restored artifact with actual observed values, the C6-R1 transient fixture classification, and the denial-baseline comparison |
| `W2-C9-CONSERVATION-AND-GATES.md` | C9 unchanged-input conservation proof, C9 evidence identities, host gates, qualifying manifest |
| `FINAL-RECEIPTS.md` | Custody chain, compiler/artifact identity, actual outcomes, conservation, gates, **D1 disposition** |
| `SEAL.md` | This file |

## 2. Commit shape

This directory is committed **evidence-only**. Nothing outside `.factory/evidence/**` is part of
this continuation: no production source, no formal model, no test file, no fixture, no expected
value, no comparator, no qualification configuration, no toolchain, no gate policy.

`FINAL_HEAD` = the commit that introduces this directory. Its parent is the qualifying subject:

```
QUALIFYING_HEAD = f0692f58f8f407d795175e303b2b6994efed7065
QUALIFYING_HEAD^{tree} = 5ce8728168c846d7bebb9e58b52ee260e7a2cc4c
```

Consequently the evidence-only diff (`git diff --name-only QUALIFYING_HEAD FINAL_HEAD`) is
expected to contain **only** this directory, and every qualifying input — including the ignored
rebuilt E3.1 artifact — is conserved by construction.

## 3. What was NOT done

- No production, model, fixture, expected result, comparator, authority policy, global toolchain
  or gate-policy modification.
- No test assertion, alias or domain edit; no silently skipped row; no zero-test PASS.
- No hand edit or copy of generated JS; no bypass of the Elm version guard; the 0.19.1 compiler
  was never used.
- No push, no pull/rebase, no reset, no revert of integrated work, no stash-pop.
- No VSIX, no packaging, no installation, no live dogfood, no dedicated testbed, no new formal
  axis, no successor ACT.
- C9's own evidence directory and its D2 report were **not** rewritten.
