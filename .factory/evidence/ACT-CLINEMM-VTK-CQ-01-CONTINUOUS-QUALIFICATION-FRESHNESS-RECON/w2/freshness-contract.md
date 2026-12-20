# W2 — frozen minimal qualification-freshness contract

Status: **FROZEN by this ACT** as a development-time status contract. NOT installed, NOT deployed,
NOT a default gate. It is a schema DELTA over incumbent surfaces (§1), not a new schema.

## 1. Schema delta (adapt, do not invent)

`cq01-freshness-observation-v1` is the observation record already emitted by `w3/freshness-probe.ts`.
It reuses: the gate roster (`KERNELS`/`OVERLAYS`/targets), the gate receipt JSON (`baseReceipt`),
`VTK09_BIND`, the evidence `MANIFEST.txt`, and `subject-tree.ts` for subject identity.
Gap-justified delta for CQ-02:

1. add `schemaVersion` + `fingerprintAlgorithm` (`sha256-whole-file-v1`) to every receipt;
2. record the effective SMT solver VERSION (today only `z3_path` is recorded);
3. bind the RUNNER's own source identity (`gate/vtk-qualify.ts`, `gate/kernels.ts`) as `VTK09_BIND` does manually;
4. type the non-committed-artifact input class explicitly (`inputClass: "uncommitted-build-artifact"`).

## 2. Concepts

| concept | meaning |
|---|---|
| Historical qualification | Immutable record + earned assurance at its qualified subject. Never silently rewritten. |
| Current subject | Explicit immutable Git commit/tree (`ENTRY_HEAD/TREE` or a fixture `subjectRef`), evaluated from the Git object store, plus effective environment inputs (tool identities). |
| Dependency fingerprint | Deterministic identity of the complete known input set: canonical repo-relative path, type, sha256, plus algorithm/schema version. |
| CURRENT | Accepted receipt with the required assurance scope applies to the evaluated subject AND every load-bearing input matches AND prior custody/receipt validity is established. |
| STALE | At least one load-bearing input is known to have changed relative to the accepted receipt (or a dependency was invalidated). |
| UNKNOWN / INCOMPLETE | Completeness, availability, receipt validity, tool identity or binding cannot be established. **Never equivalent to CURRENT.** |
| NOT_QUALIFIED | No accepted qualification exists for the declared scope. |

The incumbent gate's PASS/FAIL is a *run* verdict; `CURRENT/STALE/UNKNOWN/NOT_QUALIFIED` is the
freshness axis. The two are kept separate on purpose.

## 3. Status derivation (deterministic, total)

Own status of a subject, in precedence order:

1. `UNKNOWN` if any of: dependency closure unknown; receipt not declared / absent / unparseable /
   invalid verdict / scope mismatch / subject-token mismatch; a recorded input is missing or
   unreadable; an input is not commit-bound; a load-bearing tool identity is unavailable; a manifest
   line is unparseable or its section is unregistered.
2. `STALE` else if any recorded input digest differs, or any load-bearing tool identity differs.
3. `CURRENT` otherwise.

`NOT_QUALIFIED` is emitted only for a subject registered with `receiptKind: "none"`. A subject with
**no registered binding** is `UNKNOWN` (`FRESHNESS_BINDING_NOT_ESTABLISHED_IN_THIS_ACT`) with
`coverage: OUT_OF_PROBE_COVERAGE` — never CURRENT.

Dependency propagation (after own status), along registered edges only — dependency `STALE` ⇒
`STALE` (`DEPENDENCY_INVALIDATED`); dependency `UNKNOWN`/`NOT_QUALIFIED` ⇒ `UNKNOWN`; unresolved
dependency ⇒ `UNKNOWN`; cycle ⇒ `UNKNOWN`. **An edge only propagates "not CURRENT"; no proof
composition is inferred from it.**

## 4. Load-bearing invariants (as enforced by the probe)

- changed/missing input, unknown closure, unavailable identity, invalid receipt ⇒ **no CURRENT claim**;
- identical fingerprints + a valid applicable receipt may be reused across unrelated commits
  (Q10: `subjectRef = HEAD~2`, inputs byte-identical ⇒ CURRENT); absence of the historical Git object
  is neither automatic invalidity nor automatic equivalence; scope + subject token are checked;
- toolchain identity is part of the fingerprint (`dafny`, `node`, `bun`, installed `lemmascript`
  version, solver path) — declared version strings alone are NOT trusted;
- renames/deletions/type changes are observed as missing inputs (Q06);
- committed source ≠ mutable working tree: every input is read from `git cat-file blob <ref>:<path>`;
  a gitignored build artifact yields `INPUT_NOT_COMMIT_BOUND` and never CURRENT;
- whole-file matching only (conservative). No semantic-equivalence detection;
- the checker is deterministic, read-only and cheap (1.16 s, 81 inputs, 21 subjects) and executes no
  manifest-supplied command — only `git cat-file` plus a fixed tool-probe table;
- no automatic repinning, clause weakening, claim promotion or specification replacement;
- a failed/unsupported requalification preserves historical evidence and yields a typed action.

## 5. Action mapping (deterministic, explainable)

| status | action |
|---|---|
| CURRENT | `REUSE_NO_PROOF_RUN` |
| STALE (own inputs) | `QUEUE_REGISTERED_REQUALIFICATION_CANDIDATE` — only the registered `requalificationEntry` |
| STALE (dependency) | `SURFACE_DEPENDENT_REQUALIFICATION_CANDIDATE` |
| UNKNOWN (missing dependency registration) | `REGISTER_MISSING_DEPENDENCY_OR_RECON` |
| UNKNOWN (other) | `ACQUIRE_MISSING_EVIDENCE_OR_RECON` |
| NOT_QUALIFIED | `REPORT_ACCURATELY_NO_AUTOMATIC_PROOF_CAMPAIGN` |

Nothing in this ACT installs a queue, a scheduler or automatic execution.

## 6. Observed live inventory (REAL, committed subject 657ba021 / b671753c)

- 7 gate kernels: **UNKNOWN** — recorded `z3_path` `/run/current-system/sw/bin/z3` absent on this host;
  `node` observed `v26.0.0` ≠ recorded `v22.22.3`. All recorded source / overlay / frozen-contract /
  lockfile digests MATCH.
- `vtk10.elm-obligation-eligibility`: **UNKNOWN** — `INPUT_NOT_COMMIT_BOUND`
  (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js` is gitignored, absent from every
  commit). All 16 committed inputs MATCH, including both Elm source blobs and the generated model.
- `vtk05.background-delivery-authority`: **NOT_QUALIFIED**.
- 12 further subjects: **UNKNOWN** (`FRESHNESS_BINDING_NOT_ESTABLISHED_IN_THIS_ACT`).

## 7. Explicit limitations

- Whole-file only; declaration-level reuse needs a completeness mechanism (VTK-10-02's adapter
  provides one for its own closure and was NOT generalised here).
- 12 of 21 subjects are not probe-covered in this ACT (bindings not extracted).
- The probe's tool observations are host-local; the `z3` version could not be established at all.
- Fixture controls are SYNTHETIC evidence of the decision function; only `w3/inventory.json` is a
  REAL committed-state observation.
