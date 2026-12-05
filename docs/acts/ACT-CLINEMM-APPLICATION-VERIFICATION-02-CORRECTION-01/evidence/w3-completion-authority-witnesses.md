# W3 — The completion-authority witnesses C1–C7

ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W3).

File: `apps/vscode/src/dev/verify-clinemm/__tests__/verify-clinemm.completion-authority.test.ts`

    cd apps/vscode && node node_modules/.bin/vitest run --config vitest.config.verify-clinemm.ts \
        src/dev/verify-clinemm/__tests__/verify-clinemm.completion-authority.test.ts
    -> Test Files 1 passed (1), Tests 8 passed (8)

| Witness | Kind | What it establishes |
|---|---|---|
| C1.1 | LIVE (published predecessor record, NOT synthetic) | The predecessor's positive record carries `completionHeld = true` with `runtimeStatus = "completed"`, and the full-completion verifier REFUSES it, naming the completion authority. |
| C2.1 | LIVE, real production completion authority | The hold reached the MODEL at the runtime/model-request boundary; at that moment the child was `verified` and the root was still outstanding (`mandatoryOutstanding` contained `root`, root state neither `verified` nor `attested`). |
| C3.1 | LIVE, real production completion authority | After the root was legitimately settled through the model-callable `task_work_ledger` tool, the authority ACCEPTED: `completionAccepted = true`, `terminalDisposition = "completed"`, `terminalReason = "parent_completion_authorized"`, and the DURABLE snapshot carries `status = {kind: "terminal", disposition: "completed", reason: "parent_completion_authorized"}` with `root -> attested` and the child `-> verified`. |
| C4.1 / C4.2 | SYNTHETIC mutation of a live record | A `cancelled` and a `failed` runtime outcome are refused even though the completion authority accepted. |
| C5.1 | SYNTHETIC mutation of a live record | A durable snapshot whose item state was changed to `in_progress` is refused although the record carries that file's MATCHING digest. The live evidence is restored afterwards. |
| C6.1 | SYNTHETIC mutation of a live record | A foreign artifact placed inside this invocation's namespace, with a captured marker that matches its OWN content and a matching digest, is refused by the independently FROZEN marker expectations. |
| C7.1 | SYNTHETIC mutation of a live record | A failed cleanup is refused even though the completion authority accepted. |

The synthetic witnesses qualify the VERIFIER's rejection; they are labelled as
such in the file header and in every assertion, and are not live application
failures. C1 is not synthetic: it reads the immutable published predecessor
record from `docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-02/evidence/`.

The existing positive runtime/tool/command behaviour and the previous A1–A4
authority witnesses are conserved: the connected-journey suite (J1–J8) still
passes 14/14, and the whole verify-clinemm configuration passes 52/52 plus the
8 C-series witnesses.
