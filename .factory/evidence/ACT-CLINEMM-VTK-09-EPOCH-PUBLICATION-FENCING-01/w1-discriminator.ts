// VTK-09 W1 — CAUSAL DISCRIMINATOR against the REAL production kernel
// PublishedTaskStateStore.capture (apps/vscode/src/sdk/published-task-state.ts).
//
// The ACT's conditional-repair branch requires a causal discriminator:
//   (A) SAME epoch ordering + SAME sequence, DIFFERENT identity  -> differs
//   (B) SAME identity, DIFFERENT epoch ordering                  -> differs
// plus the observable consequence through the production read fence
// projectControlSeamTaskState (control-seam-authority.ts).
//
// Run: bun .factory/evidence/ACT-CLINEMM-VTK-09-EPOCH-PUBLICATION-FENCING-01/w1-discriminator.ts
import { PublishedTaskStateStore } from "../../../apps/vscode/src/sdk/published-task-state"
import { projectControlSeamTaskState } from "../../../apps/vscode/src/sdk/control-seam/control-seam-authority"

function rec(sessionId: string, taskId: string, epoch: number, stateVersion: number, seq = 1) {
	return { sessionId, taskId, epoch, stateVersion, projection: { phase: "streaming" as const, source: "shadow" as const, seq } }
}

const out: string[] = []
function line(tag: string, accepted: boolean, detail: string) {
	out.push(`${tag} accepted=${accepted} ${detail}`)
}

// Establish: newer valid publication (identity B, epoch 5).
function seeded(): PublishedTaskStateStore {
	const s = new PublishedTaskStateStore()
	s.capture(rec("sB", "tB", 5, 100))
	return s
}

// ---- Discriminator A: same epoch ordering + same sequence, DIFFERENT identity ----
{
	// (A1) different identity + OLDER epoch, otherwise same shape
	const s1 = seeded()
	const a1 = s1.capture(rec("sA", "tA", 4, 101))
	line("A1_different_identity_older_epoch", a1, `record=${JSON.stringify(s1.read())}`)
	// (A2) SAME identity + OLDER epoch (control)
	const s2 = seeded()
	const a2 = s2.capture(rec("sB", "tB", 4, 101))
	line("A2_same_identity_older_epoch", a2, `record=${JSON.stringify(s2.read())}`)
}

// ---- Discriminator B: same identity, DIFFERENT epoch ordering vs version ----
{
	// (B1) same identity + older epoch + HIGHER version -> rejected
	const s1 = seeded()
	const b1 = s1.capture(rec("sB", "tB", 4, 999))
	line("B1_same_identity_older_epoch_higher_version", b1, `epoch=${s1.read()?.epoch} v=${s1.read()?.stateVersion}`)
	// (B2) same identity + same epoch + higher version -> accepted
	const s2 = seeded()
	const b2 = s2.capture(rec("sB", "tB", 5, 101))
	line("B2_same_identity_same_epoch_higher_version", b2, `epoch=${s2.read()?.epoch} v=${s2.read()?.stateVersion}`)
}

// ---- Observable consequence through the REAL production read fence ----
{
	const s = seeded()
	// active owner is B / epoch 5; before the stale delivery the projection exists
	const before = projectControlSeamTaskState(s.read(), "sB", "tB", 5)
	out.push(`CONSEQ_before_stale_delivery projected=${before ? JSON.stringify(before) : "undefined"}`)
	// stale cross-identity older-epoch delivery
	s.capture(rec("sA", "tA", 4, 101))
	const after = projectControlSeamTaskState(s.read(), "sB", "tB", 5)
	out.push(`CONSEQ_after_stale_delivery projected=${after ? JSON.stringify(after) : "undefined"}`)
}

process.stdout.write(out.join("\n") + "\n")
