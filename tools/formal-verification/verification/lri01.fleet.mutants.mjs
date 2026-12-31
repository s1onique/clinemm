// ACT-CLINEMM-LRI-01-C2-FORMAL-VERIFICATION-AND-NATIVE-CQ-CLOSURE-01
// W2 — SEMANTIC MUTANT RUNNER for the bounded LRI-01 fleet model.
//
// Each mutant is ONE intentional semantic delta applied to a COPY of the
// verified model in a disposable directory. The MUTANT ACTS ON THE DECISION /
// TRANSITION, never on the assertion. Every unmutated input, expectation,
// roster and proof stays fixed.
//
// A kill requires an actual VERIFICATION ERROR. A parse/type error, a timeout
// or an unrelated failure is NOT a kill and is reported as INVALID.
//
// Mutants are never written into the verified default model.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"

const MODEL = "tools/formal-verification/verification/lri01.fleet-readonly-assurance.dfy"
const OUT = "/tmp/lri01-mutants"

const ROSTER = [
	{
		id: "M01",
		f: "F01",
		what: "registration CLAIM substitutes for the full authenticated identity echo",
		from: "      else if echo.id != i.requested then Failure(IdentityMismatch)",
		to: "      else if echo.id != i.claimed then Failure(IdentityMismatch)",
		expect: "F01_IdentityConservation",
	},
	{
		id: "M02",
		f: "F01",
		what: "a STALE incarnation record satisfies an old identity without echo match",
		from: "      else if echo.id != i.requested then Failure(IdentityMismatch)",
		to: "      else if echo.id != i.requested && i.registration != Stale then Failure(IdentityMismatch)",
		expect: "F01_StaleIdentityNotSatisfiedByNewIncarnation",
	},
	{
		id: "M03",
		f: "F02",
		what: "start claims READY before listener/alias completion",
		from: "  if !(acquired && listened && aliased) then StartFailed(l)",
		to: "  if !acquired then StartFailed(l)",
		expect: "F02_FailedStartNeverClaimsReady",
	},
	{
		id: "M04",
		f: "F02",
		what: "physical bind spelling taken from mutable discovery P instead of canonical B",
		from: "  r.canonicalTransport + \"/\" + dirB + \"/\" + bindLeaf",
		to: "  r.discovery + \"/\" + dirB + \"/\" + bindLeaf",
		expect: "F02_BindPathIndependentOfDiscoverySubstitution",
	},
	{
		id: "M05",
		f: "F02",
		what: "withdraw unlinks WITHOUT the boundary and record-identity check",
		from: "  if boundaryOk && recordMatches && path in t then t[path := \"REMOVED\"] else t",
		to: "  if path in t then t[path := \"REMOVED\"] else t",
		expect: "F02_RefusedWithdrawalLeavesForeignBytesIntact",
	},
	{
		id: "M06",
		f: "F02",
		what: "late start may publish after dispose / generation change",
		from: "  if !l.aliased || l.disposed || gen != l.generation then l",
		to: "  if !l.aliased then l",
		expect: "F02_LateStartAfterDisposeNeverPublishes",
	},
	{
		id: "M07",
		f: "F03",
		what: "explicit ON bypasses the enrollment permission gate",
		from: "  else if o == OverrideOn then (if enrolled then Enabled else ReachableNotPermitted)",
		to: "  else if o == OverrideOn then Enabled",
		expect: "F03_ReachabilityIsNotPermission",
	},
	{
		id: "M08",
		f: "F03",
		what: "a forbidden MUTATION route is admitted with a read bearer",
		from: "  case FleetMutate(_, _) => FleetRefusedAuthority",
		to: "  case FleetMutate(_, cred) => if cred == ReadBearer then FleetAllowedReadOnly else FleetRefusedAuthority",
		expect: "F03_MutationNeverAdmitted",
	},
	{
		id: "M09",
		f: "F04",
		what: "identity echo match is SKIPPED on routing",
		from: "  else if a.echoed != a.selected then RouteRefused(IdentityMismatch)",
		to: "  else if false then RouteRefused(IdentityMismatch)",
		expect: "F04_RoutingFidelity",
	},
	{
		id: "M10",
		f: "F04",
		what: "session binding mismatch is ACCEPTED",
		from: "  else if a.requestedSession != \"\" && a.responderSession != a.requestedSession then RouteRefused(Refused)",
		to: "  else if false then RouteRefused(Refused)",
		expect: "F04_SessionMismatchRefused",
	},
	{
		id: "M11",
		f: "F05",
		what: "a COLD authenticated absence is projected as an invented active task",
		from: "function SharedProjection(a: AuthorityFacts): RunProjection {\n  RunProjection(a.facts)\n}",
		to: "function SharedProjection(a: AuthorityFacts): RunProjection {\n  if a.state == ColdAbsent then RunProjection(a.facts[\"state\" := \"active\"]) else RunProjection(a.facts)\n}",
		expect: "F05_AvailableFactsPreserved",
	},
	{
		id: "M12",
		f: "F05",
		what: "the fleet view substitutes a NONAUTHORITATIVE instance identity",
		from: "  base[\"instanceId\" := a.instanceId][\"observedVia\":=\"fleet\"]",
		to: "  base[\"instanceId\" := a.sessionId][\"observedVia\":=\"fleet\"]",
		expect: "F05_FixedFleetProjectionEqual",
	},
	{
		id: "M13",
		f: "F06",
		what: "the result page OVERRUNS its limit",
		from: "  if |items| <= limit then items else items[0..limit]",
		to: "  items",
		expect: "F06_ResultLimitRespected",
	},
	{
		id: "M14",
		f: "F06",
		what: "the scheduler EXCEEDS its pool width",
		from: "  if width == 0 then 0 else if pending < width then pending else width",
		to: "  if width == 0 then 0 else if pending < width then pending else width + 1",
		expect: "F06_PoolWidthRespected",
	},
	{
		id: "M15",
		f: "F06",
		what: "EXPIRED queued work may start and yield a late successful payload",
		from: "  else if i.expired then Failure(Timeout)",
		to: "  else if false then Failure(Timeout)",
		expect: "F06_ExpiredQueuedWorkCannotStart",
	},
	{
		id: "M16",
		f: "F07",
		what: "an observation MUTATES the protected state",
		from: "  case ObserveListFleet => p",
		to: "  case ObserveListFleet => ProtectedState(p.taskState, p.approvalState, p.mutationState + \"x\")",
		expect: "F07_ObservationConservesProtectedState",
	},
]

const sha = (s) => createHash("sha256").update(s).digest("hex")
const base = readFileSync(MODEL, "utf8")
mkdirSync(OUT, { recursive: true })

const results = []
for (const m of ROSTER) {
	const occurrences = base.split(m.from).length - 1
	if (occurrences !== 1) {
		results.push({ id: m.id, f: m.f, status: "INVALID", why: `EDIT_LOCATION_COUNT=${occurrences}`, what: m.what })
		continue
	}
	const mutated = base.replace(m.from, m.to)
	const file = `${OUT}/${m.id}.dfy`
	writeFileSync(file, mutated, "utf8")
	const r = spawnSync("dafny", ["verify", file], { encoding: "utf8", timeout: 900000 })
	const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`
	const parseFail = /parse errors? detected|resolution\/type errors? detected/i.test(out)
	const vm = out.match(/(\d+) verified,\s*(\d+) errors?/)
	const verified = vm ? Number(vm[1]) : -1
	const errors = vm ? Number(vm[2]) : -1
	const killed = !parseFail && errors > 0
	const errorLines = out
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => /Error:|This is the postcondition|Related location|assertion might not hold/.test(l))
		.slice(0, 8)
	results.push({
		id: m.id,
		f: m.f,
		status: killed ? "KILLED" : parseFail ? "INVALID" : "SURVIVED",
		verified,
		errors,
		parseFail,
		expectedTheorem: m.expect,
		mutantSha256: sha(mutated),
		what: m.what,
		errorLines,
	})
}

const killedCount = results.filter((r) => r.status === "KILLED").length
console.log(
	JSON.stringify(
		{ modelSha256: sha(base), total: results.length, killed: killedCount, results },
		null,
		2,
	),
)
