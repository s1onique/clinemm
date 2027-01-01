# W0 — Host authority refusal (execution work plane closed)

ACT: ACT-CLINEMM-OPD-02-C8-COMPLETE-TRUSTED-POLICY-CTX-AND-NATIVE-CURRENT-CLOSURE-01
Item: c8-w0-custody
Observed: execution session, after C8 ledger DAG installation

## Capability probe (actual tool results, this session)

| Capability | Tool | Actual result |
| --- | --- | --- |
| Shell / command execution | `run_commands` | `authority_not_established -- NOT a tool or system failure. Clarify with user before proceeding.` |
| Git custody observation | `inspect_git` | `status: refused`, `reason: authority_unbound`, `authorityApplied: false` |
| Repository file inventory | `list_repository_files` | `status: refused`, `reason: authority_unbound`, `authorityApplied: false` |
| Exact-text content search | `search_workspace_text` | `status: refused`, `reason: authority_unbound`, `authorityApplied: false` |
| Bounded SHA-256 integrity | `scoped_integrity_verify` | `status: refused`, `reason: authority_unbound`, `refusedCount: 1`, `authorityApplied: false` |
| File content read | `read_files` | **authorized** (observed `AGENTS.md`, `.git/HEAD`, `.git/refs/heads/main`, `.git/config`, `.git/packed-refs`) |

## What was actually observed (read-only)

From persisted git metadata read with `read_files`:

- `.git/HEAD` -> `ref: refs/heads/main`
- `.git/refs/heads/main` -> `df5c2501b435a5defcb01db38a6cba1adc2ab47f`
- `.git/config` -> `[remote "origin"] url = git@github.com:s1onique/clinemm.git`,
  `hooksPath = .husky/_`, `[branch "main"] merge = refs/heads/main`
- `.git/packed-refs` present (checkpoint refs under `refs/cline/checkpoints/...`)

Therefore the live authorized checkout is on branch `main` of
`git@github.com:s1onique/clinemm.git`, at HEAD
`df5c2501b435a5defcb01db38a6cba1adc2ab47f`.

**Classification against the preparation observation.** The ACT preparation observed
HEAD `97660b98a23c68847c335f9173687bf88fa89efb`. Live HEAD is
`df5c2501b435a5defcb01db38a6cba1adc2ab47f`: history has advanced. Per the ACT this is
not a HALT condition by itself — the actual clean subject is used and any source/evidence
input changes are classified by actual bytes rather than by transplanting stale receipts.
That classification could not be completed because content hashing, listing, searching
and git inspection are all refused.

## Why W0's acceptance predicate cannot be satisfied

The W0 predicate requires:

1. live toplevel / HEAD / tree / origin / branch / clean porcelain / active operation /
   lock / stash count / foreign worktree inventory — **unavailable**: `inspect_git` refused
   and shell git unavailable. The tree object id, porcelain cleanliness, operation markers,
   stash count and worktree count were **NOT_OBSERVED**.
2. frozen C1/C4/C5/C6/C7 source and evidence identity bound by **actual blob hashes** —
   **unavailable**: no hashing capability (`scoped_integrity_verify` refused) and no shell.
3. pinned `nix develop path:./tools/formal-verification` probe for Dafny 4.11.0 /
   Z3 4.16.0 / Node v22.22.3 and repo-pinned Bun 1.4.4 — **NOT_EXECUTED**: no process
   execution capability.
4. recursive include/source dependency discovery — **unavailable**: no listing or
   recursive search capability.

## Smallest missing prerequisite (exact)

Host authorization for process execution and repository read inspection in this session,
specifically:

- `run_commands` (shell) authority established for the authorized checkout
  `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`, and
- host authority binding for the read-only inspection tools
  (`inspect_git`, `list_repository_files`, `search_workspace_text`,
  `scoped_integrity_verify`), which all returned `authority_unbound`.

## Effect on the remaining C8 obligations

Every downstream obligation depends on W0 and on process execution:

- `c8-w1-full-dispatch` — needs execution of the frozen C7 dispatcher to obtain the
  executed RED, and needs a commit for the first implementation.
- `c8-w2-ctx-residual` — needs execution of the incumbent CTX composed campaign and the
  two owning test commands.
- `c8-w3-native-registration` — needs the canonical `preflightPinnedEnvironment` probe
  executed under `nix develop`.
- `c8-w4-executable-qualification` — needs `dafny verify`/`dafny audit`, mutation runs and
  `qualify.sh --adversarial --target`.
- `c8-w5-accept-current` — needs `selective-requalify.ts` and `freshness-status.ts`.
- `c8-w6-final-seal` — needs git commits, manifest verification and the two host-executed
  gates.

No synthetic PASS, no fabricated receipt and no unvalidated implementation was produced.
The C8 ledger DAG was installed before the refusal was established.
