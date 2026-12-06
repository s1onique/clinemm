# HCE-03 / W0 — Containment, targeted recon, and isolation-substrate selection

**ACT:** ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-03 (HCE-03)
**Disposition reached:** `HALT_EVAL_ISOLATION_UNPROVEN`
**Everything below is observed, not assumed. Failed commands are quoted with their exact error.**

---

## W0.1 — Repository entry

| Fact | Value | How observed |
| --- | --- | --- |
| ENTRY_HEAD | `1d49d1f2908c36e5d329fca9ffdc77d9b8d5ab32` | `git rev-parse HEAD` |
| Branch | `main` | `git branch --show-current` |
| ENTRY tree | `9f4adce0cfebd450f26c485e638565ef4e3ce16d` | `git rev-parse HEAD^{tree}` |
| Working tree | clean (empty `git status --short`) | `git status --short` |
| Protected stashes (untouched) | `stash@{0} On main: twl-wip`, `stash@{1} On main: hep-baseline` | `git stash list` |
| Frozen source commit present | `57f68bd7552845c977352db1adf27122a51e78fe` resolves as `commit` | `git cat-file -t 57f68bd…` |

No stash was applied, dropped, or mutated. No historical content-bearing artifact was published.
The exhausted MC-02 parent session was not resumed.

## W0.2 — Existing runner located (repair seams)

The MC-01/MC-02 execution substrate is the single file:
`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/mc01-arm-harness.ts`.
It drives the **real production agent core** `@cline/sdk` → `ClineCore` (the same core the
VS Code extension and CLI use) and supplies only the headless approval capability.

Seam map against the established defects (D1–D6):

| Defect | Where | Observation |
| --- | --- | --- |
| D1 isolation | `mc01-arm-harness.ts` L82-84 (`requestToolApproval: async () => ({approved:true})`), L128-130 (`toolPolicies: {"*": {autoApprove:true, enabled:true}}`) | wildcard approval + always-approve callback; no enforced containment |
| D2 iteration counting | runner computes iterations from the (pre-execution empty) event array | value stays 0 |
| D3 lifecycle supervision | L144-153 polls `core.getActiveRuntimeSnapshot(sessionId).status` and treats `completed\|failed\|idle\|aborted` as terminal | unqualified snapshot-status polling |
| D4 evidence loss | L87-92 records raw `agent_event`; downstream aggregation keys by iteration | non-conserving aggregation |
| D5 conservation verifier | verifier initializes `AgentConfigLoader` itself | supplies the transition it should verify; the MC-02 conservation verifier is **not present in-tree** (`grep -rl AgentConfigLoader` → only `StateManager.ts`, `AgentConfigLoader.ts`) |
| D6 overstatement | probe/evidence classification labels | command calls called "verification"; reasoning effort called wire config |

Original acceptance probe (unchanged): `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/verifier/mc01-accept.probe.test.ts`.
Original task instruction: `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/task-instruction.txt`.
Frozen experiment identities (verified present): HEAD `57f68bd…`, tree `3f7289da…`.

## W0.3 — Executable isolation substrate: ALL local mechanisms probed and found unavailable

The agent tool-execution context on this host is itself confined
(`TMPDIR=…/clinemm-sandbox-temp-*`; home writes, `sandbox_apply`, `utimes`, `nice(2)` all
returned `Operation not permitted`). Every OS-level containment substrate was therefore
executably probed. Exact results:

| Substrate | Probe | Result |
| --- | --- | --- |
| macOS Seatbelt (`sandbox-exec`) | `sandbox-exec -p '(version 1)(allow default)' /bin/echo x`; and `-f <deny-policy>` | `sandbox-exec: sandbox_apply: Operation not permitted` (exit 71) — **unusable** |
| Host write confinement | `touch ~/probe`, `mkdir ~/.config/…` | `Operation not permitted` — the process cannot mutate home/config |
| Tart disposable macOS guest | `tart run clinemm-sonoma-export --no-graphics` | `Error: utimes(2) failed: Operation not permitted` — **unusable** |
| Docker / Lima / Colima | `which docker podman lima limactl colima` | absent |
| Podman applehv Linux VM | `podman machine init` (image `quay.io/podman/machine-os:5.8`, ~2.8G downloaded OK) then `podman machine start` | init + image succeeded; boot failed: `Error Domain=VZErrorDomain Code=1 Description="Internal Virtualization error. Failed to issue IOSurface sandbox extension."` (vfkit) — **unusable via supported path** |
| Podman headless vfkit | manual `vfkit` without `--gui`/`virtio-gpu` | got past device setup with **no IOSurface error**; failed only because the gvproxy socket was absent → headless *possible* only by hand-wiring `vfkit`+`gvproxy`+ignition |
| Podman headless toggle | `podman machine init/set/start --help` | no GUI/graphics/headless option exposed |
| Pre-existing VM/container endpoint | `podman machine list` / local socket scan | none running |

**Conclusion.** No *supported, already-executable* OS-level containment substrate can enforce
the W1 boundary from this execution context. The only promising avenue (headless `vfkit` with
manually wired `gvproxy` + ignition + podman-remote socket) is a bespoke virtualization
project — explicitly out of scope (“Do not install a new sandbox framework” / “HALT rather
than expand the ACT into an infrastructure project”).

## W0.4 — Frozen repair scope (for reopening)

Bounded repair surface when containment becomes available:
- `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/mc01-arm-harness.ts` (D1 external
  approval authority, D3 authoritative terminal observation, D4 conservation).
- `.../evidence/verifier/mc01-accept.probe.test.ts` (original oracle, unchanged) plus a
  *recovered* MC-02 conservation verifier (D5).

No second experiment system, no new abstraction for a single call site.

## Missing prerequisite (exact) and reopen condition

**Missing prerequisite:** an execution context that can apply real OS-level containment —
one of: (a) a host where `sandbox_apply` succeeds (Seatbelt), OR (b) a supported local
VM/container that actually boots (`podman machine start` without the `IOSurface sandbox
extension` failure), OR (c) an already-running isolated container/VM endpoint reachable by the
supervisor. None is present; the process is confined with no privilege to create one.

**Reopen condition:** provide (a), (b), or (c), then execute W1 authority witnesses
(PC1–PC5 / AW1–AW10) against the real `ClineCore` tool-dispatch path. Until then, paid MC-02
execution remains prohibited and no later gate (W2–W5) is claimed.

**Credentials:** the pre-existing `~/.config/containers/auth.json` was never read into any
trial artifact; no operator credential was copied or exposed.
