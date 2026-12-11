# LCAQ-01 — Entry gate, capture class and terminal disposition

**Qualified historical source:** `ecb6e5f65438ba1c3f124e4b80929d5af5d4fbd6`
(repository HEAD at the time of this record; working tree clean).

**Terminal disposition: `CAPTURE_INSUFFICIENT`.**

**Witness A (ordinary exhaustion + continuation): NOT OBTAINED.**
**Witness B (production child entitlement): NOT_EXERCISED.**

**Boundary actually observed.** READ ONLY against the laboratory. Nothing was
launched, installed, packaged, reloaded, signalled or configured by this agent.
No production source change, no host-helper change, no new launcher, no new
diagnostic, no packaging, no stagnation-policy change, and no predecessor ACT
was reopened. The incumbent dogfood instance (`~/.vscodium-clinemm`) was not
mutated.

**Evidence class.** The determination below rests on filesystem inspection of
the ACTUALLY INSTALLED artifact, on the installed artifact's own byte content,
on live process/socket/owner state, and on read-only enumeration of the
laboratory's stored records. No behavioural claim rests on an execution that
was not performed, and no witness is reported as obtained.

---

## 1. Decisive finding — the installed artifact is not the qualified source

| fact | value | source |
| --- | --- | --- |
| qualified source for this ACT | `ecb6e5f65438ba1c3f124e4b80929d5af5d4fbd6` (committed 2026-12-11 06:51:46 +0300) | `git rev-parse HEAD`, `git log -3` |
| installed laboratory extension | `s1onique.clinemm-4.1.26-c0508f6a8` | `~/.vscodium-lab/extensions/extensions.json`, `.obsolete` |
| installed `sourceHead` | `c0508f6a8de71de8c3352c562122b6499e47aaa1` (committed 2026-12-10 14:27:34 +0300) | `.../s1onique.clinemm-4.1.26-c0508f6a8/build-provenance.json` |
| installed `extensionVersion` | `4.1.26-c0508f6a8` | `build-provenance.json`, `.vsixmanifest`, `cline-data/globalState.json` (`clineVersion`) |

The installed artifact identifies ITSELF as built from `c0508f6a8` (IAC-01-C1).
That is **two commits behind** the qualified source:

```
ecb6e5f65  RAO-01-C1  isolate the logical-admission diagnostic ...   (QUALIFIED SOURCE)
2af74b6c8  RAO-01     expose the authoritative logical admission ... (ABSENT from artifact)
c0508f6a8  IAC-01-C1  publish the authoritative host resource env... (INSTALLED)
```

`git diff --stat c0508f6a8 ecb6e5f65` is exactly the RAO-01 + RAO-01-C1 surface
(9 files, 1488 insertions): the logical-admission receipt, its incident-archive
projection, its profile-registry entry and its two witness suites.

## 2. Decisive finding — the receipt producer does not exist in the artifact

Recursive scan of the whole installed extension tree
(`~/.vscodium-lab/extensions/s1onique.clinemm-4.1.26-c0508f6a8/`, including
`dist/extension.js`, 28 236 051 bytes, `dist/plugin-runtime/`,
`runtime-assets/`):

| needle | occurrences in installed artifact |
| --- | --- |
| `logical_admission` | **0** |
| `CLINEMM_LOGICAL_ADMISSION_RECEIPT` | **0** |
| `isLogicalAdmissionReceiptEnabled` | **0** |
| `admissionOutcome` | **0** |
| `admissionRefusalReason` | **0** |
| `logicalRequests` | 12 |
| `LOGICAL_REQUEST_LIMIT_EXHAUSTED` | 2 |
| `CLINE_RESOURCE_MAX_LOGICAL_REQUESTS` | 1 |
| `taskResourceBudget` | 5 |

The pre-existing, now-obsolete `s1onique.clinemm-4.1.26-7162dfd82` build (source
`7162dfd822d42a5c32aec42db73febf1efb3e050`) also carries **0** occurrences of
`logical_admission`.

**Interpretation (explicitly bounded).** The ADMISSION mechanism is bundled and
reachable (the refusal token and the limit surfaces are present). The
**per-admission RECEIPT observation introduced by RAO-01 is entirely absent**.
In the qualified source the receipt is emitted from exactly one place and is
gated three ways:

- `apps/vscode/src/sdk/model-behavior-trace-runtime.ts:414-415` — the sink
  property `onLogicalAdmission` returns the recorder function ONLY when
  `isLogicalAdmissionReceiptEnabled()` is true; otherwise it is `undefined`;
- `...:329-332` — the recording function re-checks the same gate and then
  records event `"logical_admission"`;
- `sdk/packages/agents/src/agent-runtime.ts:2684,2710` — the runtime emits only
  when the sink exposes `onLogicalAdmission`.

Consequently, on the installed artifact, **no admissible `logical_admission`
record can be produced under any configuration**: the
`CLINEMM_LOGICAL_ADMISSION_RECEIPT` opt-in has no reader, because the literal
does not exist in the bundle.

## 3. Entry-gate verification, item by item

| gate item | verdict | evidence |
| --- | --- | --- |
| Exact installed artifact provenance | **FAIL** | installed `sourceHead` = `c0508f6a8…`, not `ecb6e5f65…` (§1) |
| Correct laboratory identity and storage isolation | **PASS** | `~/.vscodium-lab/{user-data,extensions,cline-data,workspaces}`; lab editor process `VSCodium --user-data-dir …/.vscodium-lab/user-data --extensions-dir …/.vscodium-lab/extensions` (pid 65758, started Thu Dec 10 15:58:41 2026) |
| Model-behaviour recorder armed | **NOT ESTABLISHED** | the recorder exists in the artifact, but its live arming cannot be established without a receipt, and no receipt is possible (§2) |
| Logical admission receipts enabled | **FAIL — IMPOSSIBLE** | receipt code absent from the artifact (§2) |
| Effective allocation/authorization of 4 from ACTUAL admission receipts | **FAIL — NOT ESTABLISHED** | no receipt can exist, so the required authority source is unavailable; not inferred from environment configuration, per the directive |
| No delegated automatic grants | **NOT ESTABLISHED** | requires receipts to observe; `CLINEMM_AUTONOMOUS_EXECUTION_RESOURCE_GRANT` absent from the lab host environment |
| No automatic accounting-loss reauthorization | **NOT ESTABLISHED** | requires receipts to observe; `CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS` absent from the lab host environment |
| No mutation of the incumbent dogfood instance | **PASS** | this ACT performed read-only operations only; repository working tree clean |

Environment facts observed on the seam-owning lab extension host (pid 65835),
recorded as CONTEXT and explicitly **not** used as a substitute for receipts:
`CLINE_DATA_DIR=/Volumes/UserData/Users/chistyakov/.vscodium-lab/cline-data`
present; `CLINE_RESOURCE_MAX_LOGICAL_REQUESTS`,
`CLINEMM_LOGICAL_ADMISSION_RECEIPT`,
`CLINEMM_AUTONOMOUS_EXECUTION_RESOURCE_GRANT` and
`CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS` all absent.

## 4. Live laboratory state (incumbent control seam)

| object | observed value |
| --- | --- |
| seam dir | `~/.vscodium-lab/cline-data/control-seam/` (mode `0700`) |
| `enabled.json` | `{"enabled":true}` |
| `mutation.json` | `{"v":1,"enabled":true,"allowContentRead":true}` |
| `owner.json` | `instanceId 65835-02ea748c784fa64a3d6b25caa2bd1573`, `pid 65835`, `startedAt 1796907523770` |
| `control.sock` | `srw-------`, mtime Dec 10 15:58 — the listener belongs to the 65835 host |
| seam-owning host | lab extension host pid 65835, started Thu Dec 10 15:58:42 2026, i.e. started while the installed tree was `4.1.26-7162dfd82` |
| second lab extension host | pid 44175, started Dec 11 07:10 (after the `c0508f6a8` install); `owner.json` was NOT taken over by it |

Both reachable lab builds (`7162dfd82` and `c0508f6a8`) predate RAO-01, so the
control seam — whichever host owns it — drives an artifact that cannot emit the
required receipts.

## 5. Stored-record enumeration (nothing exported because nothing exists)

| location | `logical_admission` occurrences |
| --- | --- |
| `~/.vscodium-lab/cline-data/sessions/` (all 25 sessions, incl. `1796901766976_ygvoh`) | **0** |
| `~/.vscodium-lab/user-data/User/globalStorage/s1onique.clinemm/completion-incidents/` | **0** |
| `~/.vscodium-lab/extensions/` (both installed builds) | **0** |

Newest lab session activity is `1796901766976_ygvoh` (last write Dec 10 15:02),
i.e. there is no pre-existing live capture that could be re-read either.

**Distinction preserved.** What the artifact CAN record is PHYSICAL provider
dispatch (`provider-request-captures/`, `usage-observability/`, `runtime-diag/`
`activity.publication.v1`). A physical dispatch capture is **not** a logical
admission; the two were not conflated, and incomplete receipt coverage was not
treated as proof of conservation.

## 6. Why the two decisive witnesses could not be obtained

- **Witness A** requires four admitted logical operations, the exact consumed
  chain `0→1→2→3→4`, a denial with `LOGICAL_REQUEST_LIMIT_EXHAUSTED`, and
  counter stability on denial — all established FROM RECEIPTS. Those receipts
  have no producer in the installed artifact (§2). Executing a disposable task
  against this artifact would still yield zero admissible records; running it
  anyway would consume provider authority for evidence that cannot be captured.
- **Witness A continuation** requires the same task and the same accounting
  epoch and an authoritative refusal; without a receipt there is no accounting
  epoch to bind the continuation to.
- **Witness B** requires parent AND child admission receipts plus shared-counter
  continuity and a bounded combined consumption. Same blocker: not exercised
  (`NOT_EXERCISED`).

The blocker is upstream of both witnesses: it is the ARTIFACT. It is not the
model's willingness to delegate and not the control surface's availability.

## 7. What this record does NOT claim

- It does **not** claim a containment VIOLATION — none was observed.
- It does **not** claim the global authority is inactive: the admission
  mechanism is bundled, and its live activity was simply not observable through
  this artifact.
- It does **not** treat a behavioural physical-dispatch pattern as a logical
  admission, and it makes no conservation claim from incomplete coverage.

## 8. Terminal outcome and the one action that unblocks it

**`CAPTURE_INSUFFICIENT`** — the installed artifact cannot produce the evidence
class this ACT requires, because the observation capability (RAO-01) lives two
commits ahead of what is installed.

**Unblocking action (operator-owned, one step).** Install and launch a
laboratory artifact built from `ecb6e5f65438ba1c3f124e4b80929d5af5d4fbd6` (or
later) so that its `build-provenance.json` reports
`sourceHead = ecb6e5f65…` with `sourceQualification = SOURCE_QUALIFIED`; keep the
existing `~/.vscodium-lab` profile, control seam and `io.clinemm.host-helper`
LaunchAgent; launch once with `CLINE_RESOURCE_MAX_LOGICAL_REQUESTS=4` and
`CLINEMM_LOGICAL_ADMISSION_RECEIPT=1`, and with
`CLINEMM_AUTONOMOUS_EXECUTION_RESOURCE_GRANT` and
`CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS` explicitly unset. Both
witnesses then become obtainable with **no production change**, no host-helper
change, no new launcher and no new diagnostic.

**SPM-01 recommendation: NOT YET.** SPM-01 should follow a PASS
(`TASK_GLOBAL_RECOVERY_INFERENCE_CONTAINMENT_LIVE_QUALIFIED`). This run is
`CAPTURE_INSUFFICIENT`, so recommending SPM-01 now would promote unqualified
authority; the single operator action in this section must land first.

