/**
 * ACT-CLINEMM-CQ-06-C4-C1-VTK03-DUAL-SCOPE-MANDATORY-CQ-ENROLLMENT-01 — W1b
 * focused discriminators for the VTK-03 EXECUTED executable-input binding.
 *
 * RED before the repair: the two VTK-03 gate-kernel registrations did NOT
 * bind `overlay.harness` / `overlay.differential`, so a harness byte change was
 * costless (the six-input fingerprint was unchanged). GREEN after the repair:
 * both are whole-file `runner` inputs read from the incumbent `runner_identities`
 * map. Synthetic fixtures over the real OVERLAYS/KERNELS + buildRegistrations;
 * no proof execution.
 */
import { expect, test } from "bun:test";
import {
	FixtureSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	inputClosureFingerprint,
	parseGateKernelReceipt,
	sha256Hex,
	type Snapshot,
	type SnapshotEntry,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	GATE_FLAKE_LOCK_PATH,
	GATE_LOCKFILE_PATH,
	GATE_PACKAGE_JSON_PATH,
	GATE_RUNNER_PATHS,
	buildRegistrations,
	type GateKernelBinding,
	type Registration,
} from "./registrations.ts";
import { KERNELS, OVERLAYS } from "../gate/kernels.ts";

const VTK03_KERNEL_IDS = ["renewal-classification", "renewal-decision"] as const;

class MemSnapshot implements Snapshot {
	readonly ref = "synthetic";
	readonly commit = "synthetic-commit";
	readonly tree = "synthetic-tree";
	private readonly files: Record<string, string>;
	private readonly subjects: Record<string, { readonly tree: string; readonly files: Record<string, string> }>;
	constructor(
		files: Record<string, string>,
		subjects: Record<string, { readonly tree: string; readonly files: Record<string, string> }> = {},
	) {
		this.files = files;
		this.subjects = subjects;
	}
	read(path: string): SnapshotEntry {
		const text = this.files[path];
		if (text === undefined) {
			return { path, exists: false, objectType: "absent", mode: null, sha256: null, bytes: null };
		}
		const bytes = Buffer.from(text, "utf8");
		return { path, exists: true, objectType: "blob", mode: "100644", sha256: sha256Hex(bytes), bytes };
	}
	readText(path: string): string | null {
		return this.files[path] ?? null;
	}
	subjectProvenance(commit: string): {
		readonly resolvedCommit: string | null;
		readonly resolvedTree: string | null;
		readBlobSha256(path: string): string | null;
	} | null {
		const s = this.subjects[commit];
		if (s === undefined) return null;
		return {
			resolvedCommit: commit,
			resolvedTree: s.tree,
			readBlobSha256: (path: string) => {
				const text = s.files[path];
				return text === undefined ? null : sha256Hex(text);
			},
		};
	}
}

const HARNESS = "synth/harness_vtk03.dfy";
const DIFFERENTIAL = "synth/vtk03.differential.ts";

interface SynthSubject {
	readonly subjectId: string;
	readonly overlayId: string;
	readonly kernelSymbol: string;
}

/**
 * Synthetic two-scope VTK-03-shaped accepted fixture. The shared HARNESS and
 * DIFFERENTIAL bytes are committed in the qualified subject. The receipt records
 * them in `runner_identities` (the incumbent `runner` reader) unless
 * `recordHarness` is false.
 */
function synthVtk03(
	subjects: readonly SynthSubject[],
	opts: { recordHarness?: boolean; mutateEntry?: (entry: Record<string, unknown>) => void } = {},
) {
	const recordHarness = opts.recordHarness !== false;
	const files: Record<string, string> = {
		"synth/overlay.json": "overlay-bytes",
		"synth/contract.md": "contract-bytes",
		"synth/prod.ts": "prod-bytes",
		[GATE_LOCKFILE_PATH]: "lock-bytes",
		[GATE_PACKAGE_JSON_PATH]: JSON.stringify({ dependencies: { lemmascript: "0.6.21" } }),
		[GATE_FLAKE_LOCK_PATH]: JSON.stringify({ nodes: { nixpkgs: { locked: { rev: "rev-abc", repo: "nixpkgs" } } } }),
		"tools/formal-verification/qualify.sh": "#!/bin/sh\n",
		"tools/formal-verification/flake.nix": "{}\n",
		[HARNESS]: "harness-bytes-v1",
		[DIFFERENTIAL]: "differential-bytes-v1",
	};
	for (const r of GATE_RUNNER_PATHS) files[r] = `runner:${r}`;
	const sha = (p: string): string => sha256Hex(files[p] as string);
	const qualifiedCommit = "a".repeat(40);
	const qualifiedTree = "b".repeat(40);
	const registrations: Registration[] = [];
	const indexEntries: Record<string, unknown>[] = [];
	const subjectFiles: Record<string, string> = {
		[HARNESS]: files[HARNESS] as string,
		[DIFFERENTIAL]: files[DIFFERENTIAL] as string,
	};

	for (const s of subjects) {
		const runnerIdentities: Record<string, string> = {};
		for (const r of GATE_RUNNER_PATHS) runnerIdentities[r] = sha(r);
		if (recordHarness) {
			runnerIdentities[HARNESS] = sha(HARNESS);
			runnerIdentities[DIFFERENTIAL] = sha(DIFFERENTIAL);
		}
		const entry: Record<string, unknown> = {
			scope: "BASE_PROOF_QUALIFICATION",
			verdict: "PASS",
			act_id: s.subjectId,
			act_id_tokens: [s.subjectId],
			fingerprint_algorithm: "sha256-whole-file-v1",
			production_sources: { "synth/prod.ts": sha("synth/prod.ts") },
			lockfile_sha256: sha(GATE_LOCKFILE_PATH),
			runner_identities: runnerIdentities,
			schema_version: "vtk-gate-receipt-v2",
			dafny: "4.11.0",
			node: "v22.22.3",
			bun: "1.4.4",
			lemmascript: "0.6.21",
			z3_path: "/x/z3",
			effective_tool_identities: {
				z3_version: "4.16.0",
				solver: { kind: "z3", version: "4.16.0" },
				environment: { nixpkgs_rev: "rev-abc", flake_lock_sha256: sha(GATE_FLAKE_LOCK_PATH) },
			},
			kernels: {
				[s.overlayId]: {
					overlay_sha256: sha("synth/overlay.json"),
					frozen_contract_sha256: sha("synth/contract.md"),
					verification_errors: 0,
					verification_timeouts: 0,
					per_declaration: [{ symbol: s.kernelSymbol, verified: 1 }],
				},
			},
		};
		if (opts.mutateEntry !== undefined) opts.mutateEntry(entry);
		const receiptPath = `synth/receipts/${s.subjectId}.json`;
		files[receiptPath] = JSON.stringify([entry]);
		const requiredInputs = [
			{ path: "synth/overlay.json", role: "overlay" },
			{ path: "synth/contract.md", role: "frozen-contract" },
			{ path: "synth/prod.ts", role: "production-source" },
			{ path: HARNESS, role: "runner" },
			{ path: DIFFERENTIAL, role: "runner" },
			{ path: GATE_LOCKFILE_PATH, role: "lockfile" },
			...GATE_RUNNER_PATHS.map((p) => ({ path: p, role: "runner" })),
		];
		const registration: Registration = {
			subjectId: s.subjectId,
			family: "SYNTH",
			kind: "GATE_KERNEL",
			declaredScope: "synth.scope",
			historical: { disposition: "QUALIFIED", earnedLevel: "SYNTH", scope: "synth.scope", evidenceRoot: null },
			binding: {
				kind: "gate-canonical-receipt-json",
				receiptPath,
				primaryScope: "BASE_PROOF_QUALIFICATION",
				requiredScopes: ["BASE_PROOF_QUALIFICATION"],
				receiptSubjectMarker: s.subjectId,
				overlayId: s.overlayId,
				kernelSymbol: s.kernelSymbol,
				requiredInputs,
			},
			dependencies: [],
			requalificationEntry: "tools/formal-verification/qualify.sh --kernel synth",
			requiredDafnyVersion: "4.11.0",
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: ["tools/formal-verification/qualify.sh", "tools/formal-verification/flake.nix"],
		};
		registrations.push(registration);
		const acceptedPath = `synth/accepted/${s.subjectId}.json`;
		files[acceptedPath] = files[receiptPath] as string;
		const requiredPaths = requiredInputs.map((r) => r.path);
		const recorded: Record<string, string> = {};
		for (const p of requiredPaths) {
			if (p === HARNESS || p === DIFFERENTIAL) {
				if (recordHarness) recorded[p] = sha(p);
			} else recorded[p] = sha(p);
		}
		const forSubject = recordHarness
			? requiredPaths
			: requiredPaths.filter((p) => p !== HARNESS && p !== DIFFERENTIAL);
		const fingerprint = inputClosureFingerprint(recorded, forSubject) ?? "f".repeat(64);
		for (const p of requiredPaths) subjectFiles[p] = files[p] as string;
		indexEntries.push({
			acceptanceId: `ACC-SYNTH-${s.subjectId}`,
			subjectId: s.subjectId,
			qualificationScope: "synth.scope",
			requestedScope: "synth.scope",
			receiptPath: acceptedPath,
			receiptSha256: sha256Hex(files[acceptedPath] as string),
			requiredScopes: ["BASE_PROOF_QUALIFICATION"],
			inputFingerprint: fingerprint,
			acceptanceState: "ACCEPTED",
			acceptedByAct: "ACT-SYNTH",
			qualifiedSubjectCommit: qualifiedCommit,
			qualifiedSubjectTree: qualifiedTree,
		});
	}
	files[ACCEPTED_RECEIPT_INDEX_PATH] = JSON.stringify({
		schema: ACCEPTED_RECEIPT_INDEX_SCHEMA,
		entries: indexEntries,
	});
	const subjectsMap = { [qualifiedCommit]: { tree: qualifiedTree, files: subjectFiles } };
	return { snapshot: new MemSnapshot(files, subjectsMap), registrations, files, indexEntries, qualifiedCommit };
}

const TWO: readonly SynthSubject[] = [
	{
		subjectId: "vtk-kernel.renewal-classification",
		overlayId: "vtk03.renewal-decision-core",
		kernelSymbol: "classifyRenewalProgressCore",
	},
	{
		subjectId: "vtk-kernel.renewal-decision",
		overlayId: "vtk03.renewal-decision-core",
		kernelSymbol: "decideRenewalCore",
	},
];

function obs(report: ReturnType<typeof evaluateStatus>, id: string) {
	const s = report.subjects.find((x) => x.subjectId === id);
	if (s === undefined) throw new Error(`missing subject ${id}`);
	return s;
}

test("VTK03-BIND-01 both VTK-03 registrations require the EXECUTED harness + differential as whole-file runner inputs", () => {
	const regs = buildRegistrations();
	for (const kernelId of VTK03_KERNEL_IDS) {
		const kernel = KERNELS.find((k) => k.kernelId === kernelId);
		expect(kernel).toBeDefined();
		const overlay = OVERLAYS.find((o) => o.id === kernel!.overlay);
		expect(overlay).toBeDefined();
		const reg = regs.find((r) => r.subjectId === `vtk-kernel.${kernelId}`);
		expect(reg).toBeDefined();
		const binding = reg!.binding as GateKernelBinding;
		const byPath = new Map(binding.requiredInputs.map((i) => [i.path, i.role]));
		// the EXACT overlay harness/differential paths are required, role runner
		expect(byPath.get(overlay!.harness)).toBe("runner");
		expect(byPath.get(overlay!.differential)).toBe("runner");
		// incumbent gate runner files are conserved (still runner role)
		for (const p of GATE_RUNNER_PATHS) expect(byPath.get(p)).toBe("runner");
		// the shared harness/differential appear ONCE per subject (no duplicate cardinality)
		expect(binding.requiredInputs.filter((i) => i.path === overlay!.harness).length).toBe(1);
		expect(binding.requiredInputs.filter((i) => i.path === overlay!.differential).length).toBe(1);
	}
	// both scopes share the SAME canonical overlay harness path (counted once in paths)
	const vtk03Overlay = OVERLAYS.find((o) => o.id === "vtk03.renewal-decision-core")!;
	for (const kernelId of VTK03_KERNEL_IDS) {
		const b = regs.find((r) => r.subjectId === `vtk-kernel.${kernelId}`)!.binding as GateKernelBinding;
		expect(b.requiredInputs.some((i) => i.path === vtk03Overlay.harness)).toBe(true);
	}
});

test("VTK03-BIND-02 the parser reads the harness/differential digests from runner_identities (incumbent runner role)", () => {
	const { snapshot, registrations } = synthVtk03(TWO);
	const reg = registrations[0]!;
	const binding = reg.binding as GateKernelBinding;
	const receiptText = snapshot.readText(`synth/receipts/${reg.subjectId}.json`) as string;
	const parsed = parseGateKernelReceipt(receiptText, binding);
	expect(parsed.acceptanceValid).toBe(true);
	expect(parsed.recordedInputs[HARNESS]).toBe(sha256Hex("harness-bytes-v1"));
	expect(parsed.recordedInputs[DIFFERENTIAL]).toBe(sha256Hex("differential-bytes-v1"));
});

test("VTK03-BIND-03 a fresh accepted VTK-03 binding covering the shared harness is CURRENT", () => {
	const { snapshot, registrations } = synthVtk03(TWO);
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations });
	for (const s of TWO) {
		const o = obs(report, s.subjectId);
		expect(o.applicability.status).toBe("CURRENT");
		expect(o.sourceFreshness.changed).toEqual([]);
	}
});

test("VTK03-BIND-04 a changed harness byte invalidates BOTH shared-harness scopes (INPUT_CHANGED)", () => {
	const { snapshot, registrations } = synthVtk03(TWO);
	const changed = new FixtureSnapshot(snapshot, { [HARNESS]: { replaceText: "harness-bytes-V2" } });
	const report = evaluateStatus(changed, { observer: SUPPRESSED_OBSERVER, registrations });
	for (const s of TWO) {
		const o = obs(report, s.subjectId);
		expect(o.applicability.status).not.toBe("CURRENT");
		expect(o.sourceFreshness.changed).toContain(HARNESS);
	}
});

test("VTK03-BIND-05 an unreadable/deleted harness is reported missing and cannot stay CURRENT", () => {
	const { snapshot, registrations } = synthVtk03(TWO);
	const gone = new FixtureSnapshot(snapshot, { [HARNESS]: { delete: true } });
	const report = evaluateStatus(gone, { observer: SUPPRESSED_OBSERVER, registrations });
	for (const s of TWO) {
		const o = obs(report, s.subjectId);
		expect(o.applicability.status).not.toBe("CURRENT");
		expect(o.sourceFreshness.missing).toContain(HARNESS);
	}
});

test("VTK03-BIND-06 a costless nonsemantic change to an unrelated file does not disturb the binding", () => {
	const { snapshot, registrations } = synthVtk03(TWO);
	const unrelated = new FixtureSnapshot(snapshot, { "synth/unrelated.ts": { replaceText: "unrelated-v2" } });
	const report = evaluateStatus(unrelated, { observer: SUPPRESSED_OBSERVER, registrations });
	for (const s of TWO) {
		const o = obs(report, s.subjectId);
		expect(o.applicability.status).toBe("CURRENT");
		expect(o.sourceFreshness.changed).toEqual([]);
	}
});

test("VTK03-BIND-07 an absent per-declaration proof refuses the binding (no CURRENT)", () => {
	const { snapshot, registrations } = synthVtk03(TWO, {
		mutateEntry: (entry) => {
			const kernels = entry.kernels as Record<string, { per_declaration: Array<{ symbol: string; verified: number }> }>;
			for (const k of Object.keys(kernels)) kernels[k]!.per_declaration = [{ symbol: "WRONG_SYMBOL", verified: 1 }];
		},
	});
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations });
	for (const s of TWO) {
		const o = obs(report, s.subjectId);
		expect(o.applicability.status).not.toBe("CURRENT");
	}
});

test("VTK03-BIND-08 a missing harness record leaves the required input unrecorded (no CURRENT)", () => {
	const { snapshot, registrations } = synthVtk03(TWO, { recordHarness: false });
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations });
	for (const s of TWO) {
		const o = obs(report, s.subjectId);
		expect(o.applicability.status).not.toBe("CURRENT");
		expect(o.sourceFreshness.unrecordedRequired).toContain(HARNESS);
		expect(o.sourceFreshness.unrecordedRequired).toContain(DIFFERENTIAL);
	}
});

test("VTK03-BIND-09 a conflicting/duplicate accepted index row is refused (no CURRENT)", () => {
	const { snapshot, registrations, indexEntries } = synthVtk03(TWO);
	const conflictRowsForEach = indexEntries.map((e) => ({
		...e,
		acceptanceId: `ACC-SYNTH-CONFLICT-${String(e.subjectId)}`,
		receiptSha256: "0".repeat(64),
		inputFingerprint: "0".repeat(64),
	}));
	const conflicting = new FixtureSnapshot(snapshot, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: {
			replaceText: JSON.stringify({
				schema: ACCEPTED_RECEIPT_INDEX_SCHEMA,
				entries: [...indexEntries, ...conflictRowsForEach],
			}),
		},
	});
	const report = evaluateStatus(conflicting, { observer: SUPPRESSED_OBSERVER, registrations });
	for (const s of TWO) {
		const o = obs(report, s.subjectId);
		expect(o.applicability.status).not.toBe("CURRENT");
	}
});

test("VTK03-BIND-10 both scoped receipts cover the shared harness without false ownership ambiguity", () => {
	const { snapshot, registrations, indexEntries } = synthVtk03(TWO);
	// distinct acceptance identities, same shared harness path
	expect(indexEntries.length).toBe(2);
	expect(new Set(indexEntries.map((e) => String(e.acceptanceId))).size).toBe(2);
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations });
	for (const s of TWO) {
		const o = obs(report, s.subjectId);
		expect(o.applicability.status).toBe("CURRENT");
		const b = registrations.find((r) => r.subjectId === s.subjectId)!.binding as GateKernelBinding;
		expect(b.requiredInputs.some((i) => i.path === HARNESS)).toBe(true);
	}
});
