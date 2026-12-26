import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import {
  verifyFrozenCustodyRoot,
  measureSourceInputs,
  ESPC02_FROZEN_CUSTODY_ROOTS,
  ESPC02_CONSERVED_DIGEST_ANCHORS,
} from "../../../tools/formal-verification/verification/espc02.composed.campaign.ts";

const repo = process.cwd();
const sha256 = (b: string | Buffer): string => createHash("sha256").update(b).digest("hex");
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: repo, encoding: "utf8" }).trim();
console.log(`ENTRY head=${head} tree=${tree}`);

const custody = ESPC02_FROZEN_CUSTODY_ROOTS.map((r) => verifyFrozenCustodyRoot(repo, r));
console.log("=== verifyFrozenCustodyRoot (CURRENT function) ===");
for (const c of custody) {
  console.log(`root=${c.root} entries=${c.entries} failures=${c.failures.length}`);
  for (const f of c.failures) console.log(`  ${f}`);
}
const src = measureSourceInputs(repo);
console.log("=== measureSourceInputs failures ===");
for (const f of src.failures) console.log(`  ${f}`);
console.log(`entries=${src.entries.length}`);

const HIST: Record<string, string> = {
  ".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01": "61fcbd07b356af5c4c35aec3c4d62d723c100bf9",
  ".factory/evidence/ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01": "f13a3aa8c66dcc63a98a368ec58f0a34d1d2da5d",
  ".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C1-ESPC-ENROLLMENT-AND-GUARD-CLOSURE-01": "975e2bc3f6002bc6a56a40b29b3e4911d29759a5",
  ".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01": "7c9c0ecc25acd467dfbe27a5f618e22b0b74ee1e",
};
let totalRows = 0, histValid = 0, currentMismatch = 0, evidenceLocalRows = 0, repoRelRows = 0;
console.log("=== HISTORICAL ROW ANALYSIS (original Git blob at recorded commit) ===");
for (const [root, commit] of Object.entries(HIST)) {
  const manifest = join(repo, root, "SHA256SUMS");
  if (!existsSync(manifest)) { console.log(`MISSING MANIFEST ${root}`); continue; }
  const text = readFileSync(manifest, "utf8");
  let histManifest = "";
  try {
    histManifest = execFileSync("git", ["show", `${commit}:${root}/SHA256SUMS`], { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch { console.log(`NO_HIST_MANIFEST ${root}@${commit}`); continue; }
  const manifestEq = histManifest === text;
  console.log(`manifest ${root} equalsHistorical=${manifestEq} commit=${commit}`);
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const i = line.indexOf("  ");
    if (i <= 0) { console.log(`  MALFORMED ${line}`); continue; }
    const expected = line.slice(0, i);
    const recorded = line.slice(i + 2).trim();
    totalRows++;
    const evidenceLocal = existsSync(join(repo, root, recorded));
    if (evidenceLocal) evidenceLocalRows++; else repoRelRows++;
    const blobPath = evidenceLocal ? `${root}/${recorded}` : recorded;
    let blob: string;
    try {
      blob = execFileSync("git", ["show", `${commit}:${blobPath}`], { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    } catch { console.log(`  NO_HIST_BLOB ${root}::${recorded} (path=${blobPath})`); continue; }
    const histDigest = sha256(blob);
    if (histDigest === expected) histValid++;
    else console.log(`  HIST_MISMATCH ${root}::${recorded} expected=${expected} hist=${histDigest}`);
    const curAbs = evidenceLocal ? join(repo, root, recorded) : join(repo, recorded);
    if (existsSync(curAbs)) {
      const cur = sha256(readFileSync(curAbs));
      if (cur !== expected) { currentMismatch++; console.log(`  CURRENT_DIFF root=${root} recorded=${recorded}`); }
    }
  }
}
console.log("=== HISTORICAL SUMMARY ===");
console.log(`totalRows=${totalRows} histValid=${histValid} currentMismatch=${currentMismatch} evidenceLocalRows=${evidenceLocalRows} repoRelRows=${repoRelRows}`);
console.log(`anchors=${Object.keys(ESPC02_CONSERVED_DIGEST_ANCHORS).length}`);
