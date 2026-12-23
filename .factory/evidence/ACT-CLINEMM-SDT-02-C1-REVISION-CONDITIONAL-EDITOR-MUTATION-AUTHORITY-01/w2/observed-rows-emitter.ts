// ACT-CLINEMM-SDT-02-C1 — OBSERVED-ROWS EMITTER.
//
// Emits SDT02C1_OBS rows from the REAL production decision code
// (apps/vscode/src/sdk/revision-conditional-editor-mutation.ts:
//  decideRevisionConditionalAdmission + classifyRevisionConditionalOutcome).
// This is NOT parallel test-only decision code — it imports the production
// module directly. Paired with the compiled Dafny oracle
// (sdt02c1.correspondence-harness.dfy).
//
// Run: bun observed-rows-emitter.ts

import {
	classifyRevisionConditionalOutcome,
	decideRevisionConditionalAdmission,
	type RevisionConditionalRefusal,
} from "../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation.ts"

function intStr(n: number): string {
	if (n < 10) return "0" + String(n)
	return intStr(Math.floor(n / 10)) + String(n % 10)
}

const lines: string[] = []

// Full admission boolean space (32 cases) at expected=3.
for (let i = 0; i < 32; i++) {
	const sa = Math.floor(i / 16) % 2 === 1
	const sm = Math.floor(i / 8) % 2 === 1
	const au = Math.floor(i / 4) % 2 === 1
	const pv = Math.floor(i / 2) % 2 === 1
	const vEq = i % 2 === 0
	const vAt = vEq ? 3 : 4
	const decision = decideRevisionConditionalAdmission(3, {
		subjectAvailable: sa,
		subjectMatches: sm,
		authorityAdmitted: au,
		proposalValid: pv,
		versionAtEffect: vAt,
	})
	if (decision.admitted) {
		lines.push(`SDT02C1_OBS|adm:${intStr(i)}|admitted=true|refusal=none`)
	} else {
		lines.push(
			`SDT02C1_OBS|adm:${intStr(i)}|admitted=false|refusal=${decision.refusal}`,
		)
	}
}

// Confirmed-stale / authority refusal classification.
lines.push(
	`SDT02C1_OBS|cls:stale-refusal|outcome=${classifyRevisionConditionalOutcome({
		admitted: false,
		refusal: "stale_revision" as RevisionConditionalRefusal,
		cancelledBeforeEffect: false,
		effectDispatched: false,
		hostAccepted: false,
		contentChanged: false,
		acknowledgementAmbiguous: false,
		versionMovedAtEffect: false,
	})}`,
)
lines.push(
	`SDT02C1_OBS|cls:auth-refusal|outcome=${classifyRevisionConditionalOutcome({
		admitted: false,
		refusal: "authority_refused" as RevisionConditionalRefusal,
		cancelledBeforeEffect: false,
		effectDispatched: false,
		hostAccepted: false,
		contentChanged: false,
		acknowledgementAmbiguous: false,
		versionMovedAtEffect: false,
	})}`,
)

// Full effect-observation space (admitted=true, 64 cases).
for (let j = 0; j < 64; j++) {
	const cb = Math.floor(j / 32) % 2 === 1
	const ed = Math.floor(j / 16) % 2 === 1
	const ha = Math.floor(j / 8) % 2 === 1
	const ch = Math.floor(j / 4) % 2 === 1
	const am = Math.floor(j / 2) % 2 === 1
	const vm = j % 2 === 1
	const outcome = classifyRevisionConditionalOutcome({
		admitted: true,
		cancelledBeforeEffect: cb,
		effectDispatched: ed,
		hostAccepted: ha,
		contentChanged: ch,
		acknowledgementAmbiguous: am,
		versionMovedAtEffect: vm,
	})
	lines.push(`SDT02C1_OBS|cls:${intStr(j)}|outcome=${outcome}`)
}

import { writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
writeFileSync(join(here, "observed-rows.txt"), lines.join("\n") + "\n")
process.stdout.write(lines.join("\n") + "\n")
