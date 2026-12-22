# W1 reuse assessment and production seams (ACT-CLINEMM-AA-05-11)

## Decision: PRODUCTION_DELTA=NONE (reuse; no new source this ACT)

The authorized portion of the incident-inspection workload is already covered by
incumbent capabilities; the remaining portions require genuine consent or are a
capability gap that cannot be closed inside this ACT's authority boundary.

## Actual production seams (verified present on entry subject)
- apps/vscode/src/sdk/structured-data-inspection.ts — pure bounded kernel.
- apps/vscode/src/sdk/structured-data-inspection-tool.ts — strict typed `inspect_json` over caller-supplied JSON text (no path/ref/root/grant/fs/subprocess/network).
- apps/vscode/src/sdk/sdk-tool-policies.ts — `inspect_json` in the read-class list (lines 69-81 / isReadTool 99-105); governed by the incumbent readFiles auto-approval authority, no new default.
- apps/vscode/src/sdk/vscode-runtime-builder.ts — `createStructuredDataInspectionTool()` registered at line 523 under `resolveStructuredDataInspectionEnabled()`; stable profile byte-identical.
- dogfood registry/resolver: dogfood-feature-profile.ts / dogfood-feature-activation.ts (AA-05-10).
- incumbents reused: read_files / list_files / search_codebase (read-class); parser/risk evaluator (evaluateCommandRisk / evaluateCommandRiskWithParser); command admission and containment unchanged.

## Reuse vs gap per dimension
- structured JSON inspection of already-held text -> ALREADY_SUPPORTED (reuse inspect_json; measured in AA-05-10, re-verified this ACT).
- in-workspace listing / reading / search -> ALREADY_SUPPORTED (read_files / list_files / search_codebase).
- external ~/Downloads and /tmp resource access (K01-K03, K05, K06) -> GENUINE_CONSENT_REQUIRED (outside approved workspace scope; consent preserved, no reduction claimed).
- archive import (K04 unzip) -> GENUINE_CONSENT_REQUIRED + CAPABILITY_UNAVAILABLE (no qualified protected import route; no new extraction infra implemented).
- git metadata queries (K07) -> GENUINE_CONSENT_REQUIRED (cat-file/merge-base/log -S/show/diff not in safe allowlist; no typed git-metadata read op; no shell-policy change in scope).

## Not changed
No shell decision, command-policy source, approval default, filesystem root,
native-read protection authority, subprocess/network path or containment changed.
