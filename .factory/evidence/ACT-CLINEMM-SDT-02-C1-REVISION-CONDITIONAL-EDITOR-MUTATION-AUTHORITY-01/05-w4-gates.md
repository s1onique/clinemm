# W4 — executable qualification and mandatory host gates

## Focused new suite (SYNTHETIC_REAL)

`apps/vscode/src/sdk/revision-conditional-editor-mutation.test.ts` — run with
`bunx vitest run --config ./vitest.config.ts src/sdk/revision-conditional-editor-mutation.test.ts`
(resolved bun 1.4.4): **12 passed / 12**, exit 0.

Evidence class: the real adapter + pure decision relation against a disposable
fixture modelling the installed-host guard (`MainThreadTextEditor.applyEdits`
rejects without applying when the model version moved from the version captured
at dispatch). The native receiving-side effect is established by installed-host
source proof, not by this fixture; a native extension-host testbed was NOT run.

| Case | Observed |
| --- | --- |
| current revision, authorized | committed exactly once; text changed; editCalls=1; diskWrites=0 |
| delayed stale proposal | rejected_stale; newer text conserved; editCalls=0 |
| last guarded effect boundary | version moved after capture → host rejects (false) → rejected_stale; newer text conserved |
| reopened/replaced document | same URI, reused version, different incarnation → rejected_refused (subject_mismatch) |
| scope denial | rejected_refused (authority_refused); no mutation |
| invalid range | rejected_refused (proposal_invalid); no mutation |
| no-op identity edit | no_op; committed=false |
| cancel before dispatch | cancelled; no mutation |
| ambiguous ack | indeterminate (not committed, not no_op) |
| boolean failure, no version move | rejected_unknown (not auto-stale) |
| duplicate submission | second attempt rejected_stale; no re-apply |
| precedence / bounding | frozen precedence; overlap → overlapping_edits; 300 edits → too_many_edits |

## Mandatory gates (committed-subject)

| Gate | Command | Result |
| --- | --- | --- |
| repository-hygiene | `bun factory/scripts/check-repository-hygiene.ts` | PASS, exit 0 (`26128 tracked paths, 0 ephemeral root fixtures, 0 non-portable`) |
| extension-typecheck | `bun -F @cline/vscode typecheck` (tsc --noEmit) | exit 0 |

Gates run with absolute `bun` (`/Volumes/UserData/Users/chistyakov/.bun/bin/bun`),
no PATH mutation.

## Conservation

- Incumbent disk edit path (`editor.ts` `fs.writeFile`) unchanged; not composed.
- Existing `expected_revision` / write-scope / approval behavior unchanged.
- No new model-facing tool, no formatter registration, no public wire field.
- Adapter is INTERNAL and DEFAULT-INACTIVE (no consumer registered).

## Not executed / limitations

- Native extension-host executable testbed: NOT_EXECUTED.
- Live qualification: NOT_EXECUTED. Economic effect: UNMEASURED.
