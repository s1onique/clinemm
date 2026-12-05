# Maintaining the ClineMM verification map

The feature map under [`features/`](features/) is the **maintained verification source**. This
document is the smallest workable procedure that keeps it honest, and it classifies what a
maintenance pass actually found — because "the map is wrong" and "the product is wrong" demand
different responses.

This is a procedure, not a service. There is **no** periodic agent, no scheduler, no Gardener
process and no CI-wide blocking gate.

---

## 1. The drift taxonomy (what a maintenance pass may find)

| Class | Definition | Response |
|---|---|---|
| **Documentation drift** | The map describes a path, command or observable that no longer exists, but the behaviour still works. | Fix the **map**. Never touch product code. |
| **Recipe drift** | The map's recipe is still valid in intent but its invocation is stale (renamed file, changed flag, moved entry point). | Fix the **recipe** in the map, and re-run it to prove it still drives the seam. |
| **Harness drift** | The harness/driver cannot express or observe the behaviour anymore (a seam moved, a tool was renamed, an alias changed) while the product is fine. | Fix the **harness** (`apps/vscode/src/dev/verify-clinemm/**`), never the expected behaviour. |
| **Application regression** | The product no longer does what the map says. | **Report it; do NOT edit the map to make it pass.** The expected behaviour in the map is the contract; redefining it to match a defect is the failure mode this taxonomy exists to prevent. |
| **Missing prerequisite** | The recipe needs something the environment does not provide (a credential, a built kernel, a display, a network resource). | Record the **prerequisite** and the **reopen condition**. The journey reports a failure with the reason; it is never weakened. |
| **Unavailable verification surface** | The surface cannot be reached at all in the current environment (e.g. no GUI session ⇒ no UI qualification). | Mark the affected feature's status truthfully (`UNAVAILABLE` / a scoped status) and state the exact reopen condition. |

The single rule that separates the first three from the last three: **a map edit may only change
how the behaviour is reached, never what the behaviour is.**

---

## 2. The maintenance pass (bounded, one sitting)

0. **Locate the target.** The project-local skill whose body has launch/drive sections and a
   feature map: `.cline/skills/verify-clinemm/`. There is exactly one; if that ever stops being
   true, stop and resolve which one is the target instead of guessing.

1. **Index hygiene.** Read `features/README.md` and list `features/*.md`. Every feature file must
   be linked from the README and every link must resolve; feature ids must be unique and must
   match the heading inside the file. The deterministic check does exactly this:

   ```bash
   bun .cline/skills/verify-clinemm/scripts/check-feature-map.ts
   ```

   It exits non-zero on drift (dangling link, orphan file, duplicate id, missing referenced
   repository path). It reads **only** the map and the filesystem — it never analyses product
   semantics and it can never make a regression pass.

2. **Source wave (read-only).** For each feature file, read the authority paths it names and
   answer: does the described behaviour still exist where the map says it does? Produce, per
   feature: the summary, the source entry points, likely drift (with the citation), and the live
   recipe. This wave **never drives the app and never edits files**.

3. **Reconcile.** Merge the per-feature findings into the map. A citation that proves drift gets
   fixed in the map; a claim that cannot be cited stays as it is.


4. **Live pass.** Exercise every mapped feature whose recipe is executable in the current
   environment, using the skill's own launch model — for the headless seam:

   ```bash
   cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts
   ```

   with the prerequisites from the skill's §2a (`bun run build:sdk`, and the Elm kernel built
   against a writable `ELM_HOME`). Hold three invariants throughout, whatever the failure:
   - **doctor before the first drive**, again for each fresh session, and again after any failed
     drive; a doctor failure caused by skill drift is itself drift — fix the skill and retry once;
   - **evidence survives every cleanup**, checked at its named location, never assumed;
   - **nothing a drive started outlives that drive** — failed-iteration residue is cleaned too,
     while the evidence stays.

   A feature that cannot be reached is `UNAVAILABLE` **only** with the concrete prerequisite and
   the route attempted.

5. **Triage (see §1).** Classify each finding as documentation drift, recipe drift, harness drift,
   application regression, missing prerequisite or unavailable surface. Any harness fix is
   re-driven live before it ships.

6. **Ship or stop.** For a changed pass: one focused change confined to the skill's own directory
   (its `SKILL.md`, `features/`, `scripts/`, and the harness it owns). Never edit product code in
   a maintenance pass. For a clean or blocked pass: no change, and report the coverage honestly.

---

## 3. How a future verification-maintenance ACT exercises the mapped features

A successor ACT does not need to rediscover the application. It:

1. Loads the skill (`.cline/skills/verify-clinemm/SKILL.md`) and the map (`features/`).
2. Runs the **doctor** preconditions it names (toolchain, `build:sdk`, the Elm kernel), then the
   consistency check.
3. For each mapped feature, runs the feature file's **drive recipe** and evaluates the result with
   the **existing verifier** (`apps/vscode/src/dev/verify-clinemm/evidence.ts`) rather than
   asserting by eye. The V1–V6 witnesses are the contract the verifier must keep satisfying; a
   successor ACT that changes the verifier must re-obtain the negative witnesses (V2–V4) before
   accepting GREEN.
4. Records, per feature: the recipe used, the commands invoked, the captured evidence location
   and digest, the verifier result, and the boundary that was **not** exercised.
5. Updates only the per-feature qualification status, and only in the direction the evidence
   supports — `RECIPE_ONLY` → `PRODUCTION_SEAM_QUALIFIED` → `LIVE_QUALIFIED`, or down to
   `UNAVAILABLE` when a prerequisite disappears. Inspecting a recipe never raises a status.

The smallest useful next extension is therefore **adding a feature file plus its recipe**, not
adding infrastructure: the driver, the verifier, the evidence format and the witnesses already
exist.

---

## 4. What must never happen in a maintenance pass

- Editing product code to make a mapped behaviour pass.
- Redefining an expected behaviour to match a regression.
- Reusing a previous run's evidence as evidence of the current run.
- Deleting evidence to make a run look clean.
- Adding a daemon, scheduler, Gardener process or CI-wide blocking gate.
- Raising a qualification status without a recorded run behind it.
