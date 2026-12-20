#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-04-B-C1 W0-B/C1 RED probe — review receipt integrity.
 *
 * Runs the REAL maintenance CLI `--mode stage` with malformed/weak review
 * receipts against fresh disposable fixtures and records the actual outcome of
 * the incumbent code. No assertions are smuggled in: it reports what the CLI
 * does today.
 */
import { join } from "node:path";
import {
	makeFixture,
	reviewedDriftReceipt,
	stageArgs,
	writeJson,
} from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/factory/scripts/harness-parity/maintain-comparison.fixture";

function clone<T>(v: T): T {
	return JSON.parse(JSON.stringify(v)) as T;
}

function run(name: string, mutate: (receipt: Record<string, any>) => void, raw?: (r: Record<string, any>) => void) {
	const f = makeFixture();
	const receipt = clone(reviewedDriftReceipt(f));
	mutate(receipt);
	if (raw) raw(receipt);
	const p = writeJson(join(f.base, `receipt-${name}.json`), receipt);
	const stageRoot = join(f.base, `stage-${name}`);
	const s = stageArgs(f, stageRoot, ["--candidate-commit", f.candDrift, "--review", p]);
	return {
		case: name,
		exit: s.status,
		publication_state: s.json.publication_state,
		blocked_reasons: (s.json.blocked_reasons ?? []).slice(0, 6),
		validator: s.json.stage?.validator ?? null,
	};
}

const results: unknown[] = [];

// B1: machine-flagged row addressed with negative_search only, NO disposition
// and NO justification (weak / non-substantive entry).
results.push(
	run("b1-no-disposition-no-justification", (r) => {
		r.affected = (r.affected as Record<string, any>[]).map((e) =>
			e.id === "cm.brq.probe" ? { id: e.id, negative_search: e.negative_search } : e,
		);
	}),
);

// B2: ID-only entry for a machine-flagged row (nothing else at all).
results.push(
	run("b2-id-only-entry", (r) => {
		r.affected = (r.affected as Record<string, any>[]).map((e) =>
			e.id === "cm.brq.probe" ? { id: e.id } : e,
		);
	}),
);

// B3: duplicate contradictory entries for one flagged ID (last wins today).
results.push(
	run("b3-duplicate-contradictory-entries", (r) => {
		const affected = r.affected as Record<string, any>[];
		const brq = affected.find((e) => e.id === "cm.brq.probe");
		affected.push({ id: "cm.brq.probe", disposition: "UNCHANGED_REBOUND_CONSERVED" });
		void brq;
	}),
);

// B4: unknown capability ID in the receipt (must already be rejected).
results.push(
	run("b4-unknown-id", (r) => {
		(r.affected as Record<string, any>[]).push({
			id: "cm.nope.does.not.exist",
			disposition: "CHANGED_REVIEWED",
			justification: "not a real capability",
		});
	}),
);

// B5: reviewer identity absent.
results.push(
	run("b5-no-reviewer-identity", (r) => {
		delete r.reviewer;
	}),
);

// B6: STALE_UNQUALIFIED declared as an annotation only — the row keeps its
// qualified availability/evidence/anchors (no downgrade written to catalogue).
results.push(
	run("b6-stale-annotation-only", (r) => {
		r.affected = (r.affected as Record<string, any>[]).map((e) =>
			e.id === "cm.probe.removable"
				? { id: e.id, disposition: "STALE_UNQUALIFIED", justification: "annotation only, claim left as-is" }
				: e,
		);
	}),
);

// B7: missing justification on a CHANGED_REVIEWED row (disposition only).
results.push(
	run("b7-disposition-no-justification", (r) => {
		r.affected = (r.affected as Record<string, any>[]).map((e) =>
			e.id === "cm.probe.gated" ? { ...e, justification: "" } : e,
		);
	}),
);

console.log(JSON.stringify({ act: "ACT-CLINEMM-CHP-04-B-C1", witness: "W0-B review receipt integrity (incumbent behaviour)", results }, null, 1));
