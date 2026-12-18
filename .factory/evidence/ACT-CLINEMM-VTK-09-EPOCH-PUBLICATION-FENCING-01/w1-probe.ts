import { PublishedTaskStateStore } from "../../../apps/vscode/src/sdk/published-task-state"

function rec(sessionId: string, taskId: string, epoch: number, stateVersion: number, seq = 1) {
	return { sessionId, taskId, epoch, stateVersion, projection: { phase: "streaming" as const, source: "shadow" as const, seq } }
}

const out: string[] = []
function check(name: string, got: boolean, want: boolean) {
	out.push(`${name}: got=${got} want=${want} ${got === want ? "OK" : "MISMATCH"}`)
}

// 1. current valid writer succeeds
{
	const s = new PublishedTaskStateStore()
	check("P1-current-valid-accepted", s.capture(rec("s1", "t1", 5, 100)), true)
	out.push(`  state=${JSON.stringify(s.read())}`)
}
// 2. same identity, older epoch (superseded) refused
{
	const s = new PublishedTaskStateStore()
	s.capture(rec("s1", "t1", 5, 100))
	check("P2-same-identity-older-epoch-refused", s.capture(rec("s1", "t1", 4, 101)), false)
	out.push(`  epoch=${s.read()?.epoch} stateVersion=${s.read()?.stateVersion}`)
}
// 3. valid successor (same identity newer epoch) accepted
{
	const s = new PublishedTaskStateStore()
	s.capture(rec("s1", "t1", 5, 100))
	check("P3-same-identity-successor-epoch-accepted", s.capture(rec("s1", "t1", 6, 200)), true)
	out.push(`  epoch=${s.read()?.epoch} stateVersion=${s.read()?.stateVersion}`)
}
// 4. same identity same epoch duplicate stateVersion refused
{
	const s = new PublishedTaskStateStore()
	s.capture(rec("s1", "t1", 5, 100))
	check("P4-duplicate-stateVersion-refused", s.capture(rec("s1", "t1", 5, 100)), false)
}
// 5. CANDIDATE DEFECT: cross-identity stale (older) epoch
{
	const s = new PublishedTaskStateStore()
	s.capture(rec("sB", "tB", 5, 100))
	const accepted = s.capture(rec("sA", "tA", 4, 101))
	check("P5-cross-identity-older-epoch", accepted, false /* expectation per F02 */)
	out.push(`  after=${JSON.stringify(s.read())}`)
}
// 6. cross-identity current (higher) epoch accepted (owner changed)
{
	const s = new PublishedTaskStateStore()
	s.capture(rec("sA", "tA", 4, 100))
	const accepted = s.capture(rec("sB", "tB", 5, 100))
	check("P6-cross-identity-higher-epoch", accepted, true)
	out.push(`  after=${JSON.stringify(s.read())}`)
}

process.stdout.write(out.join("\n") + "\n")
