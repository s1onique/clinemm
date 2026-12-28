// ACT-CLINEMM-MPS-04-C7 (W1.2 diagnostics) — show which oracle/producer rows differ.
import { readFileSync } from "node:fs";

const s = JSON.parse(readFileSync("/tmp/mps04c7-gate-receipt.json", "utf8"));
const oracleLines = String(s.raw.oracle.rows).split("\n").filter((l: string) => l.length > 0);
const producerLines = String(s.raw.producer.rows).split("\n").filter((l: string) => l.length > 0);
const pm = new Map<string, string>(producerLines.map((l: string) => [l.split("|")[0], l]));
for (const o of oracleLines) {
	const k = o.split("|")[0];
	const p = pm.get(k) ?? "<missing>";
	if (p !== o) {
		console.log(`DIFF ${k}\n  ORACLE  =${o}\n  PRODUCER=${p}`);
	}
}
