# ACT-CLINEMM-IEBC-01-C9-C1 — W1 NATIVE IEBC COMPOSED REGISTRATION

Authorized root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`.

## Committed subject

- ENTRY_HEAD (custody entry)   = `908a20567c1b80fa37fc1b66218f8d30852d9239`
- QUALIFYING_HEAD (W1 commit)  = `a5e4072a5292c07d52d4768239685ff4bbe83d1e`
- QUALIFYING_TREE             = `ee8ca46d756db43fbfe587e35803a92d5083c9f1`

Production / TWL delta vs ENTRY_HEAD: **EMPTY**. `git diff --name-only
908a2056… HEAD -- apps/vscode` returned no paths; no TWL implementation, test or
formal file was touched. The only changed paths are the ACT-owned evidence files
and the IEBC qualification-side registration modules listed below.

## The sixth native composed family

Subject id: `iebc01.c9.composed`
Binding kind: `iebc01-c9-composed-proof-receipt`
Scope: `IEBC01_C9_COMPOSED_SOURCE_QUALIFICATION`
Receipt schema: `IEBC01_C9_COMPOSED_QUALIFICATION_RECEIPT` v`1.0.0`
Receipt filename: `campaign-receipt.json`
Execution owner ACT: `ACT-CLINEMM-IEBC-01-C9-C1-AUTHORIZED-CHECKOUT-NATIVE-QUALIFICATION-AND-CURRENT-CLOSURE-01`
Confined evidence root: `.factory/evidence/ACT-CLINEMM-IEBC-01-C9-C1-AUTHORIZED-CHECKOUT-NATIVE-QUALIFICATION-AND-CURRENT-CLOSURE-01`
Entrypoint: `tools/formal-verification/verification/iebc01c9c1.composed.campaign.ts`
Fixed argv shape: `--ref <40-hex qualifying head> --out-dir <confined ACT invocation dir>`
Phase roster (fixed, ordered): `Q`, `F`, `M`, `X`, `ADVERSE`
Derived final phase: `FINAL_COMPOSED_QUALIFICATION`
Initial historical disposition: `PARTIAL`, `earnedLevel: null` (no accepted
receipt, no CURRENT claim).

## Files

Added:
- `tools/formal-verification/verification/iebc01c9c1.composed.roster.ts`
- `tools/formal-verification/verification/iebc01c9c1.composed.campaign.ts`
- `tools/formal-verification/status/iebc01c9c1.composed.receipt.ts`
- `tools/formal-verification/status/selective-requalify.iebc01c9.test.ts`

Modified (IEBC-only additions; all five incumbents conserved verbatim):
- `tools/formal-verification/status/composed-proof-family.ts` — exactly ONE added
  adapter (`IEBC01_C9_ADAPTER`); the adapter census is now SIX.
- `tools/formal-verification/status/registrations.ts` — exactly ONE added
  registration (`buildIebc01C9Registrations()`); no incumbent entry changed.
- `tools/formal-verification/status/selective-requalify.ts` — added the ACT-owned
  IEBC evidence root to `SELECTIVE_ALLOWED_EVIDENCE_ROOTS` only.
- `selective-requalify.{iwad01,sdt02,sdt05}.test.ts` — census expectation updated
  from FIVE to SIX with an added assertion that exactly ONE adapter has subject
  `iebc01.c9.composed`; no other assertion changed.

## Evidence

`bun test tools/formal-verification/status/selective-requalify.iebc01c9.test.ts`
→ **8 pass / 0 fail** (49 expect calls). The suite asserts:
- the adapter census is SIX, all five incumbent binding kinds are preserved and
  exactly one IEBC adapter exists with the exact imported identities;
- exactly ONE registered IEBC subject (`ACT_LOCAL_QUALIFICATION`, `PARTIAL`,
  no earned level) and exactly ONE selectable composed-proof route with the
  fixed argv tokens;
- the frozen rosters are exact (19 mutant variants, 27 X keys, X command total);
- the strict comparator rejects missing / extra / malformed / wrong-outcome rows;
- the typed receipt validator refuses arbitrary JSON with `passed: true`, refuses
  malformed JSON, refuses a wrong subject and a wrong execution owner;
- the derived aggregation refuses an empty phase set and a user-supplied final.

The read-only plan (`supportedRouteRoster(buildRegistrations())`) yields exactly
one IEBC route; the plan is NOT an execution and no receipt or accepted index
entry was created.

## Environment evidence (decisive prerequisite)

The native composed runner spawns
`nix develop --offline path:./tools/formal-verification --command <bun> <entrypoint> --ref … --out-dir …`.
With a writable `XDG_CACHE_HOME` the pinned devShell resolves offline and prints
`dafny 4.11.0` (/nix/store/n51w75qr…), `z3 4.16.0` (/nix/store/0zi7hwqg…),
`node v22.22.3` (/nix/store/k1yy2d1h…) and `SHELL_OK`. Bare `nix develop` without
a writable `XDG_CACHE_HOME` fails with a read-only nix fetcher-cache SQLite error.
Host bun is 1.4.4 and host node is v26.0.0; the campaign uses the devShell node.

## Honest residual (not yet qualified)

W2/W3 are NOT executed in this record. The campaign's X phase currently fails
closed with `X_PRODUCER_COLLECTOR_NOT_YET_QUALIFIED`: the 27-key real-seam
producer collector has not been authored, so the strict comparator has no
producer rows and the composed verdict cannot be COMPOSED_PASS. No native
selected campaign has been run, no candidate exists, no acceptance was published
and no CURRENT was computed. D1 is NOT claimed.
