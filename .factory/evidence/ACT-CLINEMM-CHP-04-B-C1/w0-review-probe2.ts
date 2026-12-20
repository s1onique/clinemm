#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-04-B-C1 W0-B supplementary probes:
 *  - duplicate/conflicting entries where BOTH retain the negative-scope status
 *  - STALE_UNQUALIFIED annotation-only on a non-decisive row (validator cannot
 *    see it), i.e. baseline availability UNKNOWN + tinted evidence + anchor.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	commitAll,
	INVENTORY,
	makeFixture,
	reviewedDriftReceipt,
	sha256,
	stageArgs,
	writeJson,
} from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/factory/scripts/harness-parity/maintain-comparison.fixture";

const out: unknown[] = [];

// B3b — duplicate conflicting entries, second retains negative_search status.
{
	const f = makeFixture();
	const receipt = JSON.parse(JSON.stringify(reviewedDriftReceipt(f))) as Record<string, any>;
	(receipt.affected as Record<string, any>[]).push({
		id: "cm.brq.probe",
		disposition: "UNCHANGED_REBOUND_CONSERVED",
		justification: "contradicts the earlier CHANGED_REVIEWED entry for the same id",
		negative_search: { status: "RE_RUN", note: "duplicate" },
	});
	const p = writeJson(join(f.base, "receipt-b3b.json"), receipt);
	const s = stageArgs(f, join(f.base, "stage-b3b"), ["--candidate-commit", f.candDrift, "--review", p]);
	out.push({
		case: "b3b-duplicate-conflicting-both-complete",
		exit: s.status,
		publication_state: s.json.publication_state,
		blocked_reasons: (s.json.blocked_reasons ?? []).slice(0, 6),
		validator: s.json.stage?.validator ?? null,
	});
}

// B6b — annotation-only STALE_UNQUALIFIED on a non-decisive catalogue row.
{
	const f = makeFixture();
	const catPath = join(f.ws, `${INVENTORY}/capabilities.json`);
	const cat = JSON.parse(readFileSync(catPath, "utf8")) as Record<string, any>;
	const row = (cat.capabilities as Record<string, any>[]).find((c) => c.id === "cm.probe.removable") as Record<string, any>;
	row.harness.clinemm = {
		availability: "UNKNOWN",
		evidence: "STRUCTURAL",
		anchors: row.harness.clinemm.anchors,
		negativeSearchScope: null,
	};
	writeFileSync(catPath, JSON.stringify(cat, null, "\t") + "\n", "utf8");
	commitAll(f.ws, "non-decisive stale row baseline");
	const digests = {
		catalogue_sha256: sha256(readFileSync(catPath)),
		coverage_sha256: sha256(readFileSync(join(f.ws, `${INVENTORY}/coverage.json`))),
		inventory_sha256: sha256(readFileSync(join(f.ws, `${INVENTORY}/source-inventory.json`))),
		pins_sha256: sha256(readFileSync(join(f.ws, `${INVENTORY}/pins.json`))),
	};
	const receipt = JSON.parse(JSON.stringify(reviewedDriftReceipt(f))) as Record<string, any>;
	receipt.baseline = {
		clinemm_snapshot_key: f.key1,
		clinemm_commit: f.c1,
		clinemm_tree: f.t1,
		...digests,
	};
	receipt.affected = (receipt.affected as Record<string, any>[]).map((e) =>
		e.id === "cm.probe.removable"
			? { id: e.id, disposition: "STALE_UNQUALIFIED", justification: "annotation only; row left UNCHANGED (claim not downgraded)" }
			: e,
	);
	const p = writeJson(join(f.base, "receipt-b6b.json"), receipt);
	const s = stageArgs(f, join(f.base, "stage-b6b"), ["--candidate-commit", f.candDrift, "--review", p]);
	const stageCat = JSON.parse(readFileSync(join(f.base, "stage-b6b", `${INVENTORY}/capabilities.json`), "utf8")) as Record<string, any>;
	const stageRow = (stageCat.capabilities as Record<string, any>[]).find((c) => c.id === "cm.probe.removable");
	out.push({
		case: "b6b-stale-annotation-only-non-decisive-row",
		exit: s.status,
		publication_state: s.json.publication_state,
		blocked_reasons: (s.json.blocked_reasons ?? []).slice(0, 6),
		validator: s.json.stage?.validator ?? null,
		stage_row_after_review: {
			availability: stageRow?.harness?.clinemm?.availability,
			evidence: stageRow?.harness?.clinemm?.evidence,
			anchor_count: stageRow?.harness?.clinemm?.anchors?.length,
			comparison: stageRow?.comparison,
		},
	});
}

console.log(JSON.stringify({ act: "ACT-CLINEMM-CHP-04-B-C1", witness: "W0-B supplementary", out }, null, 1));
