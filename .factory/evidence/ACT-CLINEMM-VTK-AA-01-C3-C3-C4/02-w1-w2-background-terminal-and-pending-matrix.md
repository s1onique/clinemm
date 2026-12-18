# ACT-CLINEMM-VTK-AA-01-C3-C3-C4 — W1/W2 P12/P13 Row Matrix

Witness: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4.background-terminal-ingress.host.test.ts`
Raw receipt: `w1-w2-c4-witness.log` — 1 file, **11 passed / 11** (exit 0).
Also run inside the affected AA batch (`w1-w2-aa-affected.log`, 8 files, 64/64 passed).

Evidence class for every row: **ESTABLISHED_REAL_PRODUCTION_SEAM** (composed real production seam; substitutions declared in 01; NOT_LIVE).

## W1 — P12 authentic background terminal ingress → ordinary command A

| Row | Status | Observed load-bearing facts |
| --- | --- | --- |
| B12-1 | ESTABLISHED_REAL_PRODUCTION_SEAM | Same owner J admitted via real `run_commands` → real `CommandJobManager` (controlled supervisor) → `exited` projection + one `command_job_terminal_committed` receipt (real exported consumer). Then distinct A under real scoped-ALL ingress: actual `allow` decision (`host_mode_all`), no own pending, exactly 1 counted SDK executor invocation. J's terminal identity and settled disposition preserved. |
| B12-2 | ESTABLISHED_REAL_PRODUCTION_SEAM | Notify-on-completion detached J: real marker registered, real terminal receipt, compiled-Elm consume decision, `drained` once, one queued wake (`delivery=queue`) through real `buildSdkControllerEnqueueTerminalWake`, transport ack observed, terminal authority settled. Next A under valid ALL: 1 admission, no inherited ASK. Enqueue vs consumption vs dispatch observed separately (ack ≠ provider dispatch). |
| B12-3 | ESTABLISHED_REAL_PRODUCTION_SEAM | Joined mode (production `join`): J delivers terminal inline with 0 forced wakes and 0 unconsumed notify obligations; subsequent A under valid ALL has no own pending and 1 admission (joined vs detached obligations conserved). |
| B12-4 | ESTABLISHED_REAL_PRODUCTION_SEAM | After the same completed-J path, ALL is revoked through the REAL mode ingress (`none`): eligible A opens a genuine owned manual ASK, 0 admissions until the current bound YES → exactly 1; matching NO control stays 0. No ambient grant from completed job, wake or terminal projection. |
| B12-5 | ESTABLISHED_REAL_PRODUCTION_SEAM | Replayed terminal receipt and repeated `command_status` observation of J through the real reachable path: idempotent — no second drain, no second wake, no duplicate A admission, no spurious own pending. |
| B12-6 | ESTABLISHED_REAL_PRODUCTION_SEAM | Foreign previous-owner J terminal while current owner B is active: J recorded `owner_mismatch`, no wake, launch owner conserved; B under ALL admits once with no inherited pending; manual B opens its own pending with 0 admissions until current bound YES. A foreign/unknown terminal cannot donate or clear current approval authority. |

## W2 — P13 independent pending conservation under background terminal ingress

| Row | Status | Observed load-bearing facts |
| --- | --- | --- |
| B13-1 | ESTABLISHED_REAL_PRODUCTION_SEAM | Current manual ASK M (one pending identity, immutable `approvalRequestId`, `messageTs`, 0 invocations). J independently terminalizes through real manager/receipt/publication for the same task. M retains original owner, identity, messageTs and actionability; J's terminal is not M; matching M YES → 1 admission, independent NO control → 0. |
| B13-2 | ESTABLISHED_REAL_PRODUCTION_SEAM | J's lawful queued terminal wake while M pending preserves the actual pending slot, committed actionable anchor and queue/hold semantics (no synthetic clearing). After M settles by its own bound decision, legal terminal delivery proceeds without phantom pending. |
| B13-3 | ESTABLISHED_REAL_PRODUCTION_SEAM | Late/duplicate/foreign J replay while new B-owned manual pending M exists: no stale task/epoch/session publication clears or rewrites M; old bound YES/NO is inert; own M response still settles appropriately. Includes current-owner and previous-owner controls. |
| B13-4 | ESTABLISHED_REAL_PRODUCTION_SEAM | Independent auto-granted ordinary occurrence X under ALL while lawful manual M is pending: X admits once with zero own pending; M remains actionable and unsettled until its own bound decision. No global phase suppression, no pending reassignment (simultaneous occurrences are reachable in the actual composed seam because X is a separate ordinary runtime occurrence, not a fabricated second pending slot). |
| B13-5 | ESTABLISHED_REAL_PRODUCTION_SEAM | Controlled J terminal containment residual (`containment_failed` postcondition override): no improper clean terminal settlement, no wake, no completion; no grant to M or new A on invented authority; lawful pending M remains conserved. Existing fail-closed protection reused, not requalified broadly. |

## P13 interaction note

The pending interaction M and the auto-granted X are distinct occurrences; the witness does not fabricate a second pending slot. The incumbent single-slot/serial admission semantics for two simultaneous *pending asks* remain as previously qualified and are not re-proved here; the reachable M-vs-background-publication interaction and M-vs-independent-auto-X interaction are exercised directly.

## Explicit scope exclusions

- No P04/P14/A7/temp-root/Seatbelt constraints or P06 mapping were exercised; no sandbox admission broadening.
- No live editor/VSIX/process execution; controlled supervisor/model/executor only.
- R11-P5 microtask-order precision and automatic runtime-occurrence identity are NOT claimed as newly proven here; they remain open for consolidated C3-C4 as instructed.
- Historical incident attribution remains CAPTURE_INSUFFICIENT.
