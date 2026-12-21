// ACT-CLINEMM-HAA-04-03-C5 — FORMAL NEGATIVE DISCRIMINATORS (proof mutants).
//
// Each mutant applies ONE textual mutation to a DISPOSABLE COPY of the verified
// C5 binding-qualification model — the source model is never mutated — and
// requires Dafny to REJECT the mutated model with a real proof failure
// (verifier errors > 0). The pristine model is verified before and after the
// campaign.
//
// Required negative discriminator classes (W1):
//   (a) enable outside dogfood, or despite an explicit disable
//   (b) identity missing / unscoped / ambiguous mapped to joined
//   (c) duplicated receipt counted twice, or distinct same-value attempts
//       collapsed
//   (d) unjoined / unknown / missing usage mapped to known zero or delivery
//   (e) late receipt bound to the wrong scope
//   (f) retention partial promoted to complete / missing producer reported as
//       CAPTURE_DISABLED
//   (g) unknown incident identity or an observer fault manufacturing a row/join
//
// Run from the repository root (pinned Dafny on PATH):
//   bun tools/formal-verification/verification/haa0403c5.mutants.ts
// Optional receipt dir:
//   --out-dir .factory/acts/ACT-CLINEMM-HAA-04-03-C5
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const DAFNY = process.env.DAFNY_BIN ?? "dafny";
const FILE = "haa0403c5.binding-qualification.dfy";
const PARENT = "haa0403.context-economics-attribution.dfy";

interface ProofMutant {
	readonly id: string;
	readonly cls: string;
	readonly property: string;
	readonly oldText: string;
	readonly newText: string;
}

const MUTANTS: readonly ProofMutant[] = [
	{
		id: "a01-ignore-profile-gate",
		cls: "(a)",
		property: "no profile other than the trusted dogfood marker may arm the capture (incl. attempted enable)",
		oldText: "  p == PDogfood && RegistryEnabled(p, o)",
		newText: "  RegistryEnabled(p, o)",
	},
	{
		id: "a01-ignore-explicit-disable",
		cls: "(a)",
		property: "an explicit operator disable inside dogfood wins over the profile default",
		oldText: "  else if o == OOff then\n    false",
		newText: "  else if o == OOff then\n    true",
	},
	{
		id: "b1-missing-identity-joined",
		cls: "(b)",
		property: "a retained observation with NO identity stays unknown, never joined",
		oldText: "    case KeyMissing => Unknown",
		newText: "    case KeyMissing => Joined([])",
	},
	{
		id: "b1-ambiguous-joined",
		cls: "(b)",
		property: "more than one retained match is ambiguous, never a join",
		oldText: "      else\n        Ambiguous",
		newText: "      else\n        Joined([])",
	},
	{
		id: "b1-wrong-scope-joins",
		cls: "(b)",
		property: "a foreign-scope invocation with an equal identity never joins",
		oldText: "  else if invs[0].scopeTag == scopeTag && invs[0].key == Key(k) then",
		newText: "  else if invs[0].key == Key(k) then",
	},
	{
		id: "b2-duplicate-counted-twice",
		cls: "(c)",
		property: "the certified attempt count is not doubled",
		oldText: "      tail.certifiedAttempts + |atts|,",
		newText: "      tail.certifiedAttempts + 2 * |atts|,",
	},
	{
		id: "b2-equal-value-attempts-collapsed",
		cls: "(c)",
		property: "distinct attempts with equal usage values are both counted",
		oldText: "    var known := KnownCount(atts);",
		newText: "    var known := if |atts| > 0 then 1 else 0;",
	},
	{
		id: "b2-unknown-usage-known-zero",
		cls: "(d)",
		property: "an absent / unsupported usage receipt is never counted as known usage",
		oldText: "    (if atts[0].usage.UsageKnown? then 1 else 0) + KnownCount(atts[1..])",
		newText: "    1 + KnownCount(atts[1..])",
	},
	{
		id: "b2-unjoined-declared-delivered",
		cls: "(d)",
		property: "refusal / unretained / unobserved presents as unjoined, never as delivered",
		oldText: "    case CauseRefused => Unjoined",
		newText: "    case CauseRefused => Joined([])",
	},
	{
		id: "b3-retention-partial-complete",
		cls: "(f)",
		property: "a truncated ring is never presented as a complete capture",
		oldText: "function CoverageCode(r: Ring): nat {\n  if Truncated(r) then 1 else 0",
		newText: "function CoverageCode(r: Ring): nat {\n  0",
	},
	{
		id: "b3-missing-producer-capture-disabled",
		cls: "(f)",
		property: "a missing producer input is UNAVAILABLE, never CAPTURE_DISABLED",
		oldText: "  if !producerPresent then\n    AUnavailable",
		newText: "  if !producerPresent then\n    ACaptureDisabled",
	},
	{
		id: "b3-unknown-incident-admits-row",
		cls: "(g)",
		property: "an incident with an unknown identity admits no record",
		oldText: "      case UnknownIdentity => []",
		newText: "      case UnknownIdentity => [Row(KeyMissing, Unknown)]",
	},
	{
		id: "b3-fault-fabricates-join",
		cls: "(g)",
		property: "an observer join fault fabricates no join",
		oldText: "  if fault then DefaultStatus(identity) else JoinOne(identity, invs, scopeTag)",
		newText: "  if fault then Joined([]) else JoinOne(identity, invs, scopeTag)",
	},
];

function sha256(v: string | Buffer) {
	return createHash("sha256").update(v).digest("hex");
}
function run(cmd: string[], cwd: string) {
	const p = spawnSync(cmd[0] as string, cmd.slice(1), { cwd, encoding: "utf8", timeout: 900_000 });
	return { status: p.status, out: `${p.stdout ?? ""}${p.stderr ?? ""}` };
}
function parseErrors(out: string): number {
	const matches = [...out.matchAll(/finished with (\d+) verified, (\d+) errors?/g)];
	if (matches.length === 0) return -1;
	const last = matches[matches.length - 1];
	return last ? Number(last[2]) : -1;
}
function stageCopy(mutation?: ProofMutant): string {
	const dir = mkdtempSync(join(tmpdir(), "haa0403c5-mut-"));
	let content = readFileSync(join(HERE, FILE), "utf8");
	if (mutation) {
		const occurrences = content.split(mutation.oldText).length - 1;
		if (occurrences !== 1) {
			throw new Error(`mutation ${mutation.id} target matched ${occurrences} times (expected 1)`);
		}
		content = content.replace(mutation.oldText, mutation.newText);
	}
	writeFileSync(join(dir, FILE), content);
	copyFileSync(join(HERE, PARENT), join(dir, PARENT));
	return dir;
}
function verifyModel(dir: string) {
	return run([DAFNY, "verify", "--verify-included-files", FILE], dir);
}

const failures: string[] = [];
const rows: string[] = [];
const receipts: Array<{ name: string; text: string }> = [];

const baseBefore = stageCopy();
const verifyBefore = verifyModel(baseBefore);
rmSync(baseBefore, { recursive: true, force: true });
const beforeErrors = parseErrors(verifyBefore.out);
if (verifyBefore.status !== 0 || beforeErrors !== 0) {
	failures.push(`BASELINE: pristine model not green (status=${verifyBefore.status}, errors=${beforeErrors})`);
}
rows.push(`BASELINE|before|status=${verifyBefore.status}|errors=${beforeErrors}`);

for (const m of MUTANTS) {
	const dir = stageCopy(m);
	let out = "";
	let status = -1;
	try {
		const r = verifyModel(dir);
		out = r.out;
		status = r.status ?? -1;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
	const errors = parseErrors(out);
	const rejected = errors > 0 && /Error:/.test(out);
	rows.push(`MUTANT|${m.cls}|${m.id}|status=${status}|errors=${errors}|rejected=${rejected}|${m.property}`);
	if (!rejected) failures.push(`MUTANT_NOT_REJECTED: ${m.id} status=${status} errors=${errors}`);
	receipts.push({ name: `haa0403c5-mutant-${m.id}.txt`, text: out });
}

const baseAfter = stageCopy();
const verifyAfter = verifyModel(baseAfter);
rmSync(baseAfter, { recursive: true, force: true });
const afterErrors = parseErrors(verifyAfter.out);
if (verifyAfter.status !== 0 || afterErrors !== 0) {
	failures.push(`BASELINE: pristine model not green after (status=${verifyAfter.status}, errors=${afterErrors})`);
}
rows.push(`BASELINE|after|status=${verifyAfter.status}|errors=${afterErrors}`);

const outDirIdx = process.argv.indexOf("--out-dir");
if (outDirIdx >= 0 && outDirIdx + 1 < process.argv.length) {
	const outDir = resolve(REPO, process.argv[outDirIdx + 1] as string);
	mkdirSync(outDir, { recursive: true });
	for (const r of receipts) writeFileSync(join(outDir, r.name), r.text);
	writeFileSync(
		join(outDir, "haa0403c5-mutants-receipt.json"),
		`${JSON.stringify(
			{
				act: "ACT-CLINEMM-HAA-04-03-C5",
				model_sha256: sha256(readFileSync(join(HERE, FILE))),
				failures,
				rows,
			},
			null,
			2,
		)}\n`,
	);
}
for (const r of rows) console.log(r);
console.log(`HAA0403C5_MUTANTS mutants=${MUTANTS.length} failures=${failures.length}`);
for (const f of failures) console.log(`FAIL ${f}`);
if (failures.length > 0) process.exit(1);
