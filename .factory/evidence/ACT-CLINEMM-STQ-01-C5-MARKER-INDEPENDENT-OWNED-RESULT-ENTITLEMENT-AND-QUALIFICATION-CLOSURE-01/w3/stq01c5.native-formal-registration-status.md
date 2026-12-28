# STQ-01-C5 W3 — native formal currentness/registration admission status

ACT: ACT-CLINEMM-STQ-01-C5-MARKER-INDEPENDENT-OWNED-RESULT-ENTITLEMENT-AND-QUALIFICATION-CLOSURE-01
Clause: "For registered affected formal contract(s), use actual native currentness/receipt admission route;
restore affected canonical registration CURRENT where applicable. Record non-registered supplemental proof
receipt as such, never claim registration. Do not create a gate roster entry or waiver."

## Observation (read-only, this session, on the committed subject)

The canonical native qualification authority lives under `tools/formal-verification/`:

- `gate/kernels.ts` — the incumbent roster of registered formal kernels.
- `status/registrations.ts` — registration/policy snapshot sources.
- `status/accepted-receipts.index.json` — accepted qualification receipts (225 lines).
- `status/freshness-status.ts` — the read-only currentness observation/`--strict` route.

Searches performed (all empty — no matching line, exit grep 1):

- `grep -rl 'stq01' tools/formal-verification/gate tools/formal-verification/status` → **no files**
- `grep -rn 'stq01c1|stq01c3|stq01c5' tools/formal-verification/gate/kernels.ts` → **no match**
- `grep -rn 'stq01' tools/formal-verification/status/registrations.ts status/freshness-status.ts status/README.md` → **no match**

## Conclusion — clause NOT_APPLICABLE (no registered affected contract)

No STQ-01 formal contract (C1 stale-terminal decision model, C3 completion-commit eligibility model, or
any of the new C5 supplemental models `stq01c5.c4-epilogue-conservation.dfy`,
`stq01c5.e31-entitlement-conservation.dfy`) is a REGISTERED contract in the native roster. Therefore:

- There is **no** canonical registration to restore CURRENT for this ACT; no native freshness status
  entry exists for these subjects and none was created.
- `freshness-status.ts --strict --require <stqSubject>` would be a manufactured roster requirement; it was
  not run and no gate roster entry, waiver, or manual receipt marking was created.
- All C5 formal artifacts (`stq01c5.*.dfy`, their oracle harnesses, the fresh oracles and the two
  production comparators) are recorded as **NON-REGISTERED SUPPLEMENTAL PROOF RECEIPTS** only. No
  registration, assurance level or currentness claim is made for them.

## Reopen condition

If the operator later registers an STQ formal kernel in `gate/kernels.ts` (a separate, operator-owned
decision outside this ACT's authority), the native currentness route must then be run for that subject id
and its CURRENT restoration recorded. Absent that registration, this clause remains NOT_APPLICABLE.

## Non-modification statement

No file under `tools/formal-verification/gate/`, `tools/formal-verification/status/`, or the acceptance
register was modified by this ACT.
