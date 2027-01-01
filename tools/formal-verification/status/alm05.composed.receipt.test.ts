// ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
//
// FOCUSED CENSUS + STRICT-PARSER CONTROLS FOR THE ALM-05 COMPOSED FAMILY.
//
// CENSUS: the ALM-05 family is registered in the incumbent canonical composed
// gate WITHOUT dropping, replacing or requalifying any foreign family.
// PARSER: the typed ALM-05 validator derives acceptance from recorded structure,
// the immutable Git execution subject and the ACTUAL artifact bytes — it never
// trusts a verdict. One clearly SYNTHETIC, contract-shaped fixture is used as
// the positive base; it is NOT accepted evidence and cannot manufacture native
// acceptance. Every negative control is an INDEPENDENT single-field mutation
// that must be refused for its intended cause.
import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
	ALM05_RECEIPT_BINDING_KIND,
	parseAlm05ComposedReceipt,
	type Alm05ComposedEvidenceView,
	type Alm05ComposedProvenance,
} from "./alm05.composed.receipt.ts";
import {
	ALM05_ADVERSE_CONTROL_IDS,
	ALM05_COMPOSED_ACT_ID,
	ALM05_COMPOSED_EVIDENCE_ROOT,
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_COMPOSED_RECEIPT_SCHEMA,
	ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	ALM05_COMPOSED_SCOPE,
	ALM05_COMPOSED_SUBJECT_ID,
	ALM05_EXECUTION_OWNER_ACT_ID,
	ALM05_FINAL_PHASE_ID,
	ALM05_MUTATION_IDS,
	ALM05_MUTATION_OBLIGATIONS,
	ALM05_ORACLE_SUBKEYS,
	ALM05_PHASE_ARTIFACT_FILES,
	ALM05_ROSTER_PATHS,
} from "../verification/alm05.composed.campaign.ts";
import {
	ALM05_CELL_RELATIONS,
	ALM05_D_EXPECTED_FIELDS,
} from "../verification/alm05.correspondence.manifest.ts";
import {
	buildAlm05ExpectedIndex,
	buildAlm05RelationCoverage,
} from "./alm05.correspondence.validator.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Receipt = Record<string, any>;

const COMMIT = "a".repeat(40);
const TREE = "b".repeat(40);
const RUNNER = "tools/formal-verification/verification/alm05.composed.campaign.ts";
const INVOCATION_ROOT = `${ALM05_COMPOSED_EVIDENCE_ROOT}/invocation-${COMMIT.slice(0, 12)}`;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const fakeSha = (label: string) => sha(`synthetic:${label}`);

function closureFingerprint(entries: { path: string; sha256: string }[]): string {
	const lines = entries.map((e) => `${e.sha256}  ${e.path}`);
	lines.sort();
	return sha(lines.join("\n"));
}

interface SyntheticFixture {
	receipt: Receipt;
	evidence: Alm05ComposedEvidenceView;
	provenance: Alm05ComposedProvenance;
}

/** SYNTHETIC, contract-shaped positive fixture — NOT accepted evidence. */
function buildSyntheticPositive(): SyntheticFixture {
	const sourceShas = new Map<string, string>();
	for (const p of ALM05_ROSTER_PATHS) sourceShas.set(p, fakeSha(`src:${p}`));
	const closure = [...sourceShas.entries()].map(([path, sha256]) => ({ path, sha256 }));
	const closureFp = closureFingerprint(closure);

	const MODEL_PATH = "tools/formal-verification/verification/alm05.typed-policy-refusal.dfy";
	const modelSource = readFileSync(`${process.cwd()}/${MODEL_PATH}`, "utf8");
	const firstEnsures = (lemmaName: string): string => {
		const lines = modelSource.split(/\r?\n/);
		const start = lines.findIndex((l) => new RegExp(`^lemma\\s+${lemmaName}\\b`).test(l));
		if (start < 0) return "";
		for (let i = start + 1; i < lines.length; i += 1) {
			if (/^(lemma|function|predicate|datatype|class|method)\s+/.test(lines[i]!)) break;
			const m = /^\s*(ensures\b.*)$/.exec(lines[i]!);
			if (m !== null) return m[1]!.trim().replace(/\s+/g, " ");
		}
		return "";
	};
	const contents: Record<string, string> = {
		"model.verify.log": "Dafny program verifier finished with 33 verified, 0 errors\n",
		"model.audit.log": "Dafny auditor completed with 0 findings\n",
		"oracle.verify.log": "Dafny program verifier finished with 1 verified, 0 errors\n",
		"oracle.audit.log": "Dafny auditor completed with 0 findings\n",
		"restore.verify.log": "Dafny program verifier finished with 33 verified, 0 errors\n",
		"restore.audit.log": "Dafny auditor completed with 0 findings\n",
		"summary-model-verify-audit.json": "{}\n",
		"oracle.stdout.log": `${ALM05_ORACLE_SUBKEYS.map((key) => {
			const fields = ALM05_D_EXPECTED_FIELDS[key as keyof typeof ALM05_D_EXPECTED_FIELDS];
			return `${key}\t${fields.join("\t")}`;
		}).join("\n")}\n`,
		"oracle.stderr.log": "",
		"summary-oracle-generation.json": "{}\n",
		"summary-mutant-roster.json": "{}\n",
		"summary-correspondence-witness.json": "{}\n",
		"correspondence-comparator.json": `${JSON.stringify({
			accepted: true,
			reasons: [],
			sourceDigest: "0".repeat(64),
			cellCount: buildAlm05ExpectedIndex().length,
			comparableCount: buildAlm05RelationCoverage().comparableRelations,
			mismatchCount: 0,
			comparisons: buildAlm05ExpectedIndex().map((cell) => ({
				arm: cell.arm,
				key: cell.key,
				equal: true,
				relation: ALM05_CELL_RELATIONS[`${cell.arm}:${cell.key}`],
			})),
		})}\n`,
		"summary-adverse-controls.json": "{}\n",
	};
	for (const id of ALM05_MUTATION_IDS) {
		const obligation = ALM05_MUTATION_OBLIGATIONS[id]!;
		contents[`mutant.${id}.log`] = [
			`# ALM-05 C9 original mutant ${id} (${obligation})`,
			`# dafny verify ${id}.dfy`,
			"# exit=4",
			"",
			`${id}.dfy(433,0): Error: a postcondition could not be proved on this return path`,
			"",
			`${id}.dfy(431,31): Related location: this is the postcondition that could not be proved`,
			`431 |   ${firstEnsures(obligation)}`,
			"",
			"Dafny program verifier finished with 30 verified, 1 errors",
			"",
		].join("\n");
	}
	for (const id of ALM05_ADVERSE_CONTROL_IDS) {
		contents[`adverse.${id}.log`] = `REFUSED cause=intended (${id}, intended=ALM05_ADVERSE)\n`;
	}
	const artifactShas = new Map<string, string>();
	const artifactContent = new Map<string, string>();
	const phases = ALM05_COMPOSED_PHASE_ROSTER.map((phaseId) => {
		const artifacts = ALM05_PHASE_ARTIFACT_FILES[phaseId].map((rel) => {
			const body = contents[rel] ?? "";
			const sha256 = sha(body);
			artifactShas.set(`${INVOCATION_ROOT}/${rel}`, sha256);
			artifactContent.set(`${INVOCATION_ROOT}/${rel}`, body);
			return { path: rel, sha256 };
		});
		return { phaseId, status: "PASS", exit: 0, artifacts };
	});

	const receipt: Receipt = {
		schema: ALM05_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: ALM05_COMPOSED_ACT_ID,
		executionOwnerAct: ALM05_EXECUTION_OWNER_ACT_ID,
		subject: { id: ALM05_COMPOSED_SUBJECT_ID, scope: ALM05_COMPOSED_SCOPE },
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
		finalPhaseId: ALM05_FINAL_PHASE_ID,
		invocation: {
			runner: RUNNER,
			startedAt: "2027-01-01T00:00:00.000Z",
			argv: ["--ref", COMMIT, "--out-dir", INVOCATION_ROOT],
		},
		qualifyingSubject: {
			requestedRef: COMMIT,
			head: COMMIT,
			tree: TREE,
			headAfter: COMMIT,
			treeAfter: TREE,
			worktreeCleanBefore: true,
			worktreeCleanAfter: true,
		},
		sourceInputs: {
			closure,
			closureFingerprint: closureFp,
			closureFingerprintAfter: closureFp,
		},
		phases,
		oracle: { subkeys: ALM05_ORACLE_SUBKEYS.map((key) => ({ key, emitted: true })) },
		mutations: ALM05_MUTATION_IDS.map((id) => ({
			id,
			intendedObligation: ALM05_MUTATION_OBLIGATIONS[id],
			killed: true,
			cause: "postcondition",
			restored: true,
		})),
		adverseControls: ALM05_ADVERSE_CONTROL_IDS.map((id) => ({
			id,
			refused: true,
			cause: "intended",
		})),
	};

	const evidence: Alm05ComposedEvidenceView = {
		readText: (rel: string) => artifactContent.get(rel) ?? null,
		sha256: (rel: string) => artifactShas.get(rel) ?? null,
	};
	const provenance: Alm05ComposedProvenance = {
		resolveTree: (c: string) => (c === COMMIT ? TREE : null),
		readBlobSha256: (c: string, p: string) =>
			c === COMMIT ? (sourceShas.get(p) ?? null) : null,
		readBlobText: (c: string, p: string) =>
			c === COMMIT && p === MODEL_PATH ? modelSource : null,
	};
	return { receipt, evidence, provenance };
}

interface ParseEnv {
	readonly evidence?: Alm05ComposedEvidenceView;
	readonly provenance?: Alm05ComposedProvenance;
}

/** Parse a single-field mutation of the SYNTHETIC positive fixture. */
function parseMutated(mutate: (r: Receipt) => void, env?: ParseEnv) {
	const base = buildSyntheticPositive();
	const receipt: Receipt = JSON.parse(JSON.stringify(base.receipt));
	mutate(receipt);
	return parseAlm05ComposedReceipt(JSON.stringify(receipt), {
		evidence: env?.evidence ?? base.evidence,
		provenance: env?.provenance ?? base.provenance,
	});
}

const rejectionCodes = (result: ReturnType<typeof parseAlm05ComposedReceipt>) =>
	result.acceptanceReasons.map((r) => r.code);

function expectRefusedFor(
	result: ReturnType<typeof parseAlm05ComposedReceipt>,
	code: string,
): void {
	expect(result.acceptanceValid).toBe(false);
	expect(rejectionCodes(result)).toContain(code);
}

describe("ALM-05 composed receipt — independent negative controls (identity/closure)", () => {
	it("wrong target (subject id) refuses ALM05_SUBJECT_ID_MISMATCH", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.subject.id = "foreign.subject";
			}),
			"ALM05_SUBJECT_ID_MISMATCH",
		);
	});

	it("wrong scope refuses ALM05_SUBJECT_SCOPE_MISMATCH", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.subject.scope = "a foreign scope";
			}),
			"ALM05_SUBJECT_SCOPE_MISMATCH",
		);
	});

	it("unsupported schema refuses ALM05_SCHEMA_UNSUPPORTED", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.schema = "FOREIGN_SCHEMA";
			}),
			"ALM05_SCHEMA_UNSUPPORTED",
		);
	});

	it("unsupported schema version refuses ALM05_SCHEMA_VERSION_UNSUPPORTED", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.schemaVersion = "9.9.9";
			}),
			"ALM05_SCHEMA_VERSION_UNSUPPORTED",
		);
	});

	it("execution-owner act mismatch refuses ALM05_EXECUTION_OWNER_ACT_MISMATCH", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.executionOwnerAct = "ACT-CLINEMM-SOMETHING-ELSE";
			}),
			"ALM05_EXECUTION_OWNER_ACT_MISMATCH",
		);
	});

	it("unconfined invocation root refuses ALM05_INVOCATION_ROOT_UNCONFINED", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.invocation.argv[3] = ".factory/evidence/ACT-CLINEMM-FOREIGN/invocation-aaaa";
			}),
			"ALM05_INVOCATION_ROOT_UNCONFINED",
		);
	});

	it("unbounded argv refuses ALM05_INVOCATION_ARGV_UNBOUNDED", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.invocation.argv = ["--ref", COMMIT];
			}),
			"ALM05_INVOCATION_ARGV_UNBOUNDED",
		);
	});

	it("dirty worktree claim refuses ALM05_EXECUTION_SUBJECT_INVALID", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.qualifyingSubject.worktreeCleanBefore = false;
			}),
			"ALM05_EXECUTION_SUBJECT_INVALID",
		);
	});

	it("wrong source-input closure fingerprint refuses ALM05_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.sourceInputs.closureFingerprint = fakeSha("wrong-fingerprint");
			}),
			"ALM05_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED",
		);
	});

	it("changed load-bearing file (provenance blob mismatch) refuses ALM05_SOURCE_INPUT_CHANGED_LOAD_BEARING_FILE", () => {
		const base = buildSyntheticPositive();
		const changedPath = ALM05_ROSTER_PATHS[0] as string;
		const provenance: Alm05ComposedProvenance = {
			resolveTree: (c) => (c === COMMIT ? TREE : null),
			readBlobSha256: (c, p) =>
				c === COMMIT
					? p === changedPath
						? fakeSha("changed-blob")
						: (base.provenance.readBlobSha256(c, p) ?? null)
					: null,
			readBlobText: () => null,
		};
		const result = parseMutated(() => {}, { provenance });
		expectRefusedFor(result, "ALM05_SOURCE_INPUT_CHANGED_LOAD_BEARING_FILE");
	});

	it("invalid output digest (artifact bytes differ) refuses ALM05_OUTPUT_DIGEST_INVALID", () => {
		const base = buildSyntheticPositive();
		const firstRel = `${INVOCATION_ROOT}/${ALM05_PHASE_ARTIFACT_FILES.MODEL_VERIFY_AUDIT[0] as string}`;
		const evidence: Alm05ComposedEvidenceView = {
			readText: () => null,
			sha256: (rel: string) =>
				rel === firstRel ? fakeSha("tampered-artifact") : (base.evidence.sha256(rel) ?? null),
		};
		expectRefusedFor(parseMutated(() => {}, { evidence }), "ALM05_OUTPUT_DIGEST_INVALID");
	});

	it("unreadable phase artifact refuses ALM05_PHASE_ARTIFACT_UNREADABLE", () => {
		const evidence: Alm05ComposedEvidenceView = {
			readText: () => null,
			sha256: () => null,
		};
		const result = parseMutated(() => {}, { evidence });
		expectRefusedFor(result, "ALM05_PHASE_ARTIFACT_UNREADABLE");
	});
});

describe("ALM-05 composed receipt — SYNTHETIC positive fixture (NOT accepted evidence)", () => {
	it("the SYNTHETIC fixture is structurally clean and is refused ONLY by the manifest-declared capture-insufficient cells", () => {
		const result = parseMutated(() => {});
		expect(result.parseError).toBeNull();
		// C10/W1b: the native parser now also re-validates CONTENT with the same
		// confined evidence reader. The fixture is structurally complete, so the
		// only remaining refusals are the frozen manifest's own capture_insufficient
		// cells. The expected SET is DERIVED from the frozen manifest, never
		// hardcoded: a hardcoded count goes stale whenever a cell's relation is
		// legitimately re-established (C11 re-established E:Q05, R:Q06b, R:Q09 and
		// R:Q14). The emitted cell set must match the manifest's set EXACTLY.
		const expectedInsufficientCells = Object.entries(ALM05_CELL_RELATIONS)
			.filter(([, kind]) => kind === "capture_insufficient")
			.map(([cell]) => cell)
			.sort();
		const emittedInsufficientCells = result.acceptanceReasons
			.filter((r) => r.code === "ALM05_CONTENT_REFUSED:ALM05_CONTENT_CORRESPONDENCE_CAPTURE_INSUFFICIENT")
			.map((r) => r.detail ?? "")
			.sort();
		const codes = result.acceptanceReasons.map((r) => r.code);
		expect(
			codes.every((c) => c === "ALM05_CONTENT_REFUSED:ALM05_CONTENT_CORRESPONDENCE_CAPTURE_INSUFFICIENT"),
		).toBe(true);
		expect(emittedInsufficientCells).toEqual(expectedInsufficientCells);
		expect(codes.length).toBe(expectedInsufficientCells.length);
		expect(result.acceptanceValid).toBe(false);
		expect(result.executionCommit).toBe(COMMIT);
		expect(result.executionTree).toBe(TREE);
		expect(result.invocationRoot).toBe(INVOCATION_ROOT);
		expect(result.executionOwnerAct).toBe(ALM05_EXECUTION_OWNER_ACT_ID);
	});

	it("rejects a non-JSON receipt text with ALM05_RECEIPT_PARSE_ERROR", () => {
		const base = buildSyntheticPositive();
		const result = parseAlm05ComposedReceipt("not-json", {
			evidence: base.evidence,
			provenance: base.provenance,
		});
		expect(result.acceptanceValid).toBe(false);
		expect(result.parseError).toBe("ALM05_RECEIPT_PARSE_ERROR");
	});

	it("rejects a JSON non-object receipt with ALM05_RECEIPT_NOT_OBJECT", () => {
		const base = buildSyntheticPositive();
		const result = parseAlm05ComposedReceipt("[1,2,3]", {
			evidence: base.evidence,
			provenance: base.provenance,
		});
		expect(result.acceptanceValid).toBe(false);
		expect(result.parseError).toBe("ALM05_RECEIPT_NOT_OBJECT");
	});
});

describe("ALM-05 composed receipt — independent negative controls (phases/mutations/controls)", () => {
	it("absent phase refuses ALM05_PHASE_REQUIRED_MISSING", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.phases = r.phases.filter((p: any) => p.phaseId !== "MUTANT_ROSTER");
			}),
			"ALM05_PHASE_REQUIRED_MISSING",
		);
	});

	it("duplicate phase refuses ALM05_PHASE_DUPLICATE", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.phases.push(JSON.parse(JSON.stringify(r.phases[0])));
			}),
			"ALM05_PHASE_DUPLICATE",
		);
	});

	it("foreign phase refuses ALM05_PHASE_FOREIGN", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.phases.push({ phaseId: "FOREIGN_PHASE", status: "PASS", exit: 0, artifacts: [] });
			}),
			"ALM05_PHASE_FOREIGN",
		);
	});

	it("stale (non-PASS) phase refuses ALM05_PHASE_NOT_PASS", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.phases[0].status = "FAIL";
			}),
			"ALM05_PHASE_NOT_PASS",
		);
	});

	it("swapped phase artifacts refuse ALM05_PHASE_ARTIFACT_REQUIRED_MISSING", () => {
		expectRefusedFor(
			parseMutated((r) => {
				const a = r.phases[0].artifacts;
				r.phases[0].artifacts = r.phases[1].artifacts;
				r.phases[1].artifacts = a;
			}),
			"ALM05_PHASE_ARTIFACT_REQUIRED_MISSING",
		);
	});

	it("malformed phase refuses ALM05_PHASE_MALFORMED", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.phases[0].phaseId = 42;
			}),
			"ALM05_PHASE_MALFORMED",
		);
	});

	it("wrong intended mutant cause refuses ALM05_MUTATION_WRONG_INTENDED_CAUSE", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.mutations[0].intendedObligation = "WrongObligation";
			}),
			"ALM05_MUTATION_WRONG_INTENDED_CAUSE",
		);
	});

	it("a mutation that did not kill refuses ALM05_MUTATION_NOT_KILLED", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.mutations[0].killed = false;
			}),
			"ALM05_MUTATION_NOT_KILLED",
		);
	});

	it("non-postcondition mutation cause refuses ALM05_MUTATION_NON_POSTCONDITION_CAUSE", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.mutations[0].cause = "syntax";
			}),
			"ALM05_MUTATION_NON_POSTCONDITION_CAUSE",
		);
	});

	it("incomplete mutant restore refuses ALM05_MUTATION_RESTORE_INCOMPLETE", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.mutations[0].restored = false;
			}),
			"ALM05_MUTATION_RESTORE_INCOMPLETE",
		);
	});

	it("missing required positive control (oracle subkey) refuses ALM05_ORACLE_SUBKEY_REQUIRED_MISSING", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.oracle.subkeys = r.oracle.subkeys.slice(1);
			}),
			"ALM05_ORACLE_SUBKEY_REQUIRED_MISSING",
		);
	});

	it("duplicate oracle subkey refuses ALM05_ORACLE_SUBKEY_DUPLICATE", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.oracle.subkeys.push({ key: r.oracle.subkeys[0].key, emitted: true });
			}),
			"ALM05_ORACLE_SUBKEY_DUPLICATE",
		);
	});

	it("foreign oracle subkey refuses ALM05_ORACLE_SUBKEY_FOREIGN", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.oracle.subkeys.push({ key: "Q99_foreign", emitted: true });
			}),
			"ALM05_ORACLE_SUBKEY_FOREIGN",
		);
	});

	it("missing required adverse control refuses ALM05_ADVERSE_CONTROL_REQUIRED_MISSING", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.adverseControls = r.adverseControls.slice(1);
			}),
			"ALM05_ADVERSE_CONTROL_REQUIRED_MISSING",
		);
	});

	it("adverse control that did not refuse refuses ALM05_ADVERSE_CONTROL_NOT_REFUSED", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.adverseControls[0].refused = false;
			}),
			"ALM05_ADVERSE_CONTROL_NOT_REFUSED",
		);
	});

	it("adverse control with wrong cause refuses ALM05_ADVERSE_CONTROL_WRONG_CAUSE", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.adverseControls[0].cause = "incidental";
			}),
			"ALM05_ADVERSE_CONTROL_WRONG_CAUSE",
		);
	});

	it("false verified metadata is refused (never trusted)", () => {
		const result = parseMutated((r) => {
			r.schema = "FOREIGN_SCHEMA"; // a genuine reason exists
			r.verified = true;
		});
		expectRefusedFor(result, "ALM05_FALSE_VERIFIED_METADATA");
	});

	it("false accepted metadata is refused (never trusted)", () => {
		const result = parseMutated((r) => {
			r.schema = "FOREIGN_SCHEMA"; // a genuine reason exists
			r.accepted = true;
		});
		expectRefusedFor(result, "ALM05_FALSE_ACCEPTED_METADATA");
	});

	it("finalPhaseId mismatch refuses ALM05_FINAL_PHASE_ID_MISMATCH", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.finalPhaseId = "SOME_OTHER_FINAL";
			}),
			"ALM05_FINAL_PHASE_ID_MISMATCH",
		);
	});

	it("acceptedCurrentClaimed not false refuses ALM05_ACCEPTED_CURRENT_CLAIMED_NOT_FALSE", () => {
		expectRefusedFor(
			parseMutated((r) => {
				r.acceptedCurrentClaimed = true;
			}),
			"ALM05_ACCEPTED_CURRENT_CLAIMED_NOT_FALSE",
		);
	});
});

// ACT-CLINEMM-ALM-05-C10 — W1b: the INDEPENDENT native acceptance boundary must
// re-validate CONTENT with the same confined artifact reader. A structurally
// perfect, digest-correct receipt whose artifacts prove nothing is refused here;
// a producer PASS and a structurally complete receipt never bypass this.
describe("ALM-05 C10 W1b — independent native gate re-validates content (C9-P0-02)", () => {
	it("a digest-correct receipt whose artifacts are EMPTY is refused at the native gate", () => {
		const base = buildSyntheticPositive();
		// digest-correct: sha matches the (empty) bytes the reader actually serves
		const evidence: Alm05ComposedEvidenceView = {
			readText: () => "",
			sha256: (rel: string) =>
				rel.includes("model.verify.log") ? sha("") : (base.evidence.sha256(rel) ?? null),
		};
		const result = parseMutated(() => {}, { evidence });
		expect(result.acceptanceValid).toBe(false);
		expect(rejectionCodes(result)).toContain(
			"ALM05_CONTENT_REFUSED:ALM05_CONTENT_ARTIFACT_EMPTY",
		);
	});

	it("a digest-correct content-invalid fixture passes STRUCTURE but is refused by CONTENT", () => {
		const result = parseMutated(() => {});
		const codes = rejectionCodes(result);
		// structural checks are clean …
		expect(codes.filter((c) => !c.startsWith("ALM05_CONTENT_REFUSED:"))).toEqual([]);
		// … and the only refusal is the content re-validation itself
		expect(codes.length).toBeGreaterThan(0);
		expect(codes.every((c) => c.startsWith("ALM05_CONTENT_REFUSED:"))).toBe(true);
	});

	it("an unreadable/absent model blob through provenance refuses the content derivation", () => {
		const base = buildSyntheticPositive();
		const provenance: Alm05ComposedProvenance = {
			resolveTree: (c: string) => base.provenance.resolveTree(c),
			readBlobSha256: (c: string, p: string) => base.provenance.readBlobSha256(c, p),
			readBlobText: () => null,
		};
		const result = parseMutated(() => {}, { provenance });
		expect(result.acceptanceValid).toBe(false);
		expect(rejectionCodes(result)).toContain(
			"ALM05_CONTENT_REFUSED:ALM05_CONTENT_MODEL_SOURCE_ABSENT",
		);
	});

	it("a content-invalid oracle row (wrong canonical field) is refused at the native gate", () => {
		const base = buildSyntheticPositive();
		const oracleRel = `${INVOCATION_ROOT}/oracle.stdout.log`;
		const original = base.evidence.readText(oracleRel) ?? "";
		const tampered = original.replace(/\tUNKNOWN\t/g, "\tPOLICY_REFUSED\t");
		expect(tampered).not.toBe(original);
		const evidence: Alm05ComposedEvidenceView = {
			readText: (rel: string) => (rel === oracleRel ? tampered : base.evidence.readText(rel)),
			sha256: (rel: string) =>
				rel === oracleRel ? sha(tampered) : base.evidence.sha256(rel),
		};
		const result = parseMutated(() => {}, { evidence });
		expect(result.acceptanceValid).toBe(false);
		expect(rejectionCodes(result)).toContain(
			"ALM05_CONTENT_REFUSED:ALM05_CONTENT_ORACLE_ROW_FIELD_MISMATCH",
		);
	});
});
