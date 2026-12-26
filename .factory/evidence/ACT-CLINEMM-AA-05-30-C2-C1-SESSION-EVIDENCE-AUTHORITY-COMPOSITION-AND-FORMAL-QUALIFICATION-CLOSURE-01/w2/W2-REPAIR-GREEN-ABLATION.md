# W2 — Bounded repair, same-case GREEN and isolated ablation

## W2.1 The bounded repair (single owning seam)

File: `apps/vscode/src/sdk/sandbox-policy.ts` (final sha256
`037b20bdf8640c9b4113028337a7eae5ae02db6bc8e57d4ed07d9c74ed62e961`).

Added `reservedHostSessionEvidenceRoots(writableRoots)`: reuses the incumbent
`resolveSessionDataDir()` (host namespace identity) canonicalized by the incumbent
`resolveRealPath`. Wired into the existing capability builder as:

```ts
readonlyRoots: [...reservedHostSessionEvidenceRoots(input.workspaceRoots)]
```

Reasoning constraints honoured:

- reuse of incumbent mechanisms only (host namespace identity + the existing
  `readonlyRoots` deny composition); no new state machine, registry, filename
  policy or live-grant dependency;
- reservation is a **namespace property**, not dependent on a live observation grant;
- extended to both containment directions: if a workspace root equals, contains, or
  is inside the namespace, the namespace is withheld as a `readonlyRoot`;
- deny-subpath is emitted LAST by `seatbelt-profile.ts buildWriteRule` (L393), so
  last-match-wins gives the withhold precedence over the allow-subpath writable rule;
- ordinary workspace rights, disjoint/external controls and existing protected-root
  filters are preserved.

## W2.2 Same-case GREEN

Restored (repair present) run of the focused witnesses:

- `aa0530c2.*` (2 tests) + `aa0530c2c1.*` (4 tests) → **6/6 GREEN**.

## W2.3 Isolated ablation (causal necessity proven)

Isolated one-site ablation of the *new minimal change only*:
`readonlyRoots: [...(false ? reservedHostSessionEvidenceRoots(...) : [])]` →
case **A2 fails** `expected [] to deeply equal [ Array(1) ]` — genuine RED,
returned twice.

Byte-exact restore verified; restored GREEN **6/6**. Final `sandbox-policy.ts`
digest `037b20bdf8640c9b4113028337a7eae5ae02db6bc8e57d4ed07d9c74ed62e961`.

## W2.4 Direct observation seam

`apps/vscode/src/sdk/aa0530c2c1.correspondence-observed-rows.test.ts` emits the
fresh live production rows (`OBSERVED_ROW ...`) measured at the real seams; those
rows are the observed side of the W3 correspondence (11 DIRECT keys, 44/44 fields).
