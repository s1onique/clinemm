// ACT-CLINEMM-AA-05-34-C5 -- STRICT VALUE COMPARATOR (W3).
//
// Reuses the C4 strict-comparator DISCIPLINE (sealed C3/C4 untouched): parse
// strictly before normalisation, typed equality, no permissive coercion, and a
// declared lossless representation of the oracle's string tokens. Compares TWO
// INDEPENDENT sets: the W1 runtime envelope and the compiled C5 oracle rows.

import { readFileSync } from "node:fs";

type Typed = string | number | boolean;
type Set = Record<string, Record<string, Typed>>;

const DECLARED_KEYS = [
  "D01","D02","D03","D04","D05","D06","D07",
  "N01","N02","N03","N04","N05a","N05b","N05c","N05d","N05e",
  "N06","N07a","N07b","N08","N09a","N09b","N10a","N10b",
  "N11a","N11b","N11c","N12","N13","N14","N15","N16",
  "E01","E01_BASELINE","E02","E03","E03b","E04a","E04b","E05a","E05b",
  "E05c","E06a","E06b","E07","E08","E09",
];

const BOOL_FIELDS = new Set([
  "catalogued","shell","launch_allowed","old_five_inherited",
  "roster_includes_dafny","roster_equals_catalog","roster_equals_old_five",
  "old_five_grant_start_allowed","old_five_roster_start_allowed",
  "model_request_start_allowed","readiness_derived_start_allowed",
  "nonfixed_argv_allowed","shell_allowed","arbitrary_path_allowed",
  "status_read_trigger_launches","activation_trigger_launches",
  "status_read_start_allowed","activation_start_allowed",
  "authorised_starts_le_one","refused_starts_le_one",
  "absent","unavailable","invalid","empty_binding",
]);

const INT_FIELDS = new Set([
  "catalog_size","roster_size","attempts","starts",
  "authority_from_known_available","authority_from_unknown","diagnostic_grants",
  "refused_attempts","refused_starts","probe_starts","bounded_reads",
]);

function familyOf(key: string): string {
  if (key.startsWith("E")) return "E";
  if (key.startsWith("N")) return "N";
  return "D";
}

type ParseResult = { set: Set; errors: string[] };

// Strict oracle parser. Tokens are represented LOSSLESSLY: bool fields accept
// ONLY "true"/"false"; int fields accept ONLY /^\d+$/ (saturation "2+" is
// rejected as an invalid count); everything else is an opaque string/enum.
function parseOracle(text: string): ParseResult {
  const set: Set = {};
  const errors: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split("|");
    if (parts[0] !== "AA0534C5_W3") { errors.push(`malformed:bad_prefix:${line}`); continue; }
    const key = parts[1];
    if (key in set) { errors.push(`duplicate_key:${key}`); continue; }
    const fields: Record<string, Typed> = {};
    for (const seg of parts.slice(2)) {
      const eq = seg.indexOf("=");
      if (eq < 0) { errors.push(`malformed:${key}:${seg}`); continue; }
      const name = seg.slice(0, eq);
      const rawVal = seg.slice(eq + 1);
      if (name in fields) { errors.push(`duplicate_field:${key}:${name}`); continue; }
      if (BOOL_FIELDS.has(name)) {
        if (rawVal === "true") fields[name] = true;
        else if (rawVal === "false") fields[name] = false;
        else errors.push(`bad_bool:${key}:${name}:${rawVal}`);
      } else if (INT_FIELDS.has(name)) {
        if (/^\d+$/.test(rawVal)) fields[name] = parseInt(rawVal, 10);
        else errors.push(`bad_int:${key}:${name}:${rawVal}`);
      } else {
        fields[name] = rawVal;
      }
    }
    set[key] = fields;
  }
  return { set, errors };
}

function runtimeToSet(env: { rows: Array<{ key: string; fields: Record<string, Typed> }> }): Set {
  const set: Set = {};
  for (const r of env.rows) set[r.key] = { ...r.fields };
  return set;
}

type Compare = {
  ok: boolean;
  reasons: string[];
  matchedKeys: number;
  mismatchedKeys: string[];
  fieldComparisons: number;
  perFamily: Record<string, { keys: number; fields: number }>;
};

// Strict typed equality: the runtime type must match exactly (bool !== int).
function typedEqual(a: Typed, b: Typed): boolean {
  return typeof a === typeof b && a === b;
}

function compare(runtime: Set, oracle: Set): Compare {
  const reasons: string[] = [];
  const mismatched: string[] = [];
  let matchedKeys = 0;
  let fieldComparisons = 0;
  const perFamily: Record<string, { keys: number; fields: number }> = {
    D: { keys: 0, fields: 0 }, N: { keys: 0, fields: 0 }, E: { keys: 0, fields: 0 },
  };
  const declared = new Set(DECLARED_KEYS);
  const seen = new Set([...Object.keys(runtime), ...Object.keys(oracle)]);
  for (const key of seen) {
    if (!declared.has(key)) reasons.push(`unexpected_key:${key}`);
  }
  for (const key of DECLARED_KEYS) {
    const fam = familyOf(key);
    perFamily[fam].keys += 1;
    const r = runtime[key];
    const o = oracle[key];
    if (!r) { reasons.push(`missing_key_runtime:${key}`); mismatched.push(key); continue; }
    if (!o) { reasons.push(`missing_key_oracle:${key}`); mismatched.push(key); continue; }
    let keyOk = true;
    const rNames = new Set(Object.keys(r));
    const oNames = new Set(Object.keys(o));
    for (const n of oNames) if (!rNames.has(n)) { reasons.push(`field_extra_oracle:${key}:${n}`); keyOk = false; }
    for (const n of rNames) if (!oNames.has(n)) { reasons.push(`field_missing_oracle:${key}:${n}`); keyOk = false; }
    for (const n of rNames) {
      if (!oNames.has(n)) continue;
      fieldComparisons += 1;
      perFamily[fam].fields += 1;
      if (!typedEqual(r[n], o[n])) {
        keyOk = false;
        const t = typeof r[n] !== typeof o[n] ? "type_mismatch" : "value_mismatch";
        reasons.push(`${t}:${key}:${n}:rt=${String(r[n])}:or=${String(o[n])}`);
      }
    }
    if (keyOk) matchedKeys += 1; else mismatched.push(key);
  }
  const ok = matchedKeys === DECLARED_KEYS.length && mismatched.length === 0 && reasons.length === 0;
  return { ok, reasons, matchedKeys, mismatchedKeys: mismatched, fieldComparisons, perFamily };
}

const RUNTIME_ENV =
  ".factory/evidence/ACT-CLINEMM-AA-05-34-C5-CAPTURE-FIRST-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01/w1-runtime/envelopes/DNE_RUNTIME/envelope-aa0534c5-w1-dne-run-2026-12-28t02.json";
const ORACLE_ROWS =
  ".factory/evidence/ACT-CLINEMM-AA-05-34-C5-CAPTURE-FIRST-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01/w3-correspondence/c5-oracle-rows.txt";

const runtimeEnvObj: any = JSON.parse(readFileSync(RUNTIME_ENV, "utf8"));
const runtimeSet = runtimeToSet(runtimeEnvObj);
const oracleText = readFileSync(ORACLE_ROWS, "utf8");
const oracleParsed = parseOracle(oracleText);
const baseSet = oracleParsed.set;

const clone = (s: Set): Set => JSON.parse(JSON.stringify(s));
function evalSet(s: Set) { const c = compare(runtimeSet, s); return { ok: c.ok, reasons: c.reasons }; }
function evalText(t: string) {
  const p = parseOracle(t);
  const c = compare(runtimeSet, p.set);
  return { ok: c.ok && p.errors.length === 0, reasons: [...p.errors, ...c.reasons] };
}
function flip(set: Set, key: string, field: string, val: Typed) { set[key][field] = val; }

type Control = { id: string; expect: string; result: { ok: boolean; reasons: string[] } };
const controls: Control[] = [];
const push = (id: string, expect: string, r: { ok: boolean; reasons: string[] }) =>
  controls.push({ id, expect, result: r });

// C01 readiness flip (both directions)
{ const s = clone(baseSet); flip(s, "E02", "readiness", "KNOWN_AVAILABLE"); push("C01_ready_flip_up", "value_mismatch", evalSet(s)); }
{ const s = clone(baseSet); flip(s, "E01", "readiness", "UNKNOWN"); push("C01_ready_flip_down", "value_mismatch", evalSet(s)); }
// C02 duplicate key
push("C02_duplicate_key", "duplicate_key",
  evalText(oracleText + "AA0534C5_W3|D01|catalogued=true|argv=--version|shell=false|launch_allowed=true\n"));
// C03 conflicting duplicate
push("C03_conflicting_duplicate", "duplicate_key",
  evalText(oracleText + "AA0534C5_W3|D01|catalogued=false|argv=x|shell=true|launch_allowed=false\n"));
// C04 missing row
{ const s = clone(baseSet); delete s["N01"]; push("C04_missing_row", "missing_key_oracle", evalSet(s)); }
// C05 bool-as-int
{ const s = clone(baseSet); flip(s, "D01", "catalogued", 1); push("C05_bool_as_int", "type_mismatch", evalSet(s)); }
// C06 absent vs false (string "false")
{ const s = clone(baseSet); flip(s, "N01", "old_five_grant_start_allowed", "false"); push("C06_absent_vs_false", "type_mismatch", evalSet(s)); }
// C07 count-as-bool
{ const s = clone(baseSet); flip(s, "D06", "catalog_size", true); push("C07_count_as_bool", "type_mismatch", evalSet(s)); }
// C08 undeclared field
{ const s = clone(baseSet); flip(s, "D01", "undeclared_extra", "x"); push("C08_undeclared_field", "field_extra_oracle", evalSet(s)); }
// C09 malformed property
push("C09_malformed_property", "malformed", evalText(oracleText.replace("catalogued=true", "cataloguedtrue")));
// C10 unexpected key
{ const s = clone(baseSet); s["ZZ99"] = { x: 1 }; push("C10_unexpected_key", "unexpected_key", evalSet(s)); }
// extended controls
{ const s = clone(baseSet); flip(s, "N08", "reason", "SOME_OTHER_VALID_TOKEN"); push("X_wrong_valid_reason", "value_mismatch", evalSet(s)); }
{ const s = clone(baseSet); flip(s, "D06", "catalog_size", 5); push("X_cardinality_6_to_5", "value_mismatch", evalSet(s)); }
push("X_saturation_2plus", "bad_int", evalText(oracleText.replace("catalog_size=6", "catalog_size=2+")));
{ const s = clone(baseSet); flip(s, "N08", "attempts", 1); push("X_attempts_falsify", "value_mismatch", evalSet(s)); }
{ const s = clone(baseSet); flip(s, "E01", "starts", 1); push("X_starts_falsify", "value_mismatch", evalSet(s)); }
{ const s = clone(baseSet); delete s["E01"]["attempts"]; push("X_missing_measured_field", "field_missing_oracle", evalSet(s)); }
{ const s = clone(baseSet); flip(s, "E01_BASELINE", "arm", "SOMETHING_ELSE"); push("X_wrong_arm", "value_mismatch", evalSet(s)); }
{ const s = clone(baseSet); s["D07"]["roster_size"] = "6"; push("X_type_coercion_int_str", "type_mismatch", evalSet(s)); }

// ---- second control batch: remaining named families + binding checks --------
push("X_duplicate_field", "duplicate_field",
  evalText(oracleText.replace("AA0534C5_W3|E01|readiness=KNOWN_AVAILABLE|",
    "AA0534C5_W3|E01|readiness=KNOWN_AVAILABLE|readiness=KNOWN_AVAILABLE|")));
push("X_wrong_key", "unexpected_key",
  evalText(oracleText.replace("AA0534C5_W3|E01|", "AA0534C5_W3|E01X|")));
{ const s = clone(baseSet); flip(s, "E01", "reason", "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE");
  push("X_foreign_effective_binding_on_ready", "value_mismatch", evalSet(s)); }
{ const s = clone(baseSet); flip(s, "E04a", "readiness", "KNOWN_AVAILABLE");
  push("X_stale_ready_after_revocation", "value_mismatch", evalSet(s)); }
{ const s = clone(baseSet); flip(s, "N08", "reason", "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE");
  push("X_forged_acceptance", "value_mismatch", evalSet(s)); }
{ const s = clone(baseSet); flip(s, "N08", "attempts", 2);
  push("X_forged_dispatch_attempts", "value_mismatch", evalSet(s)); }

function checkFamilies(env: any): string[] {
  const errs: string[] = [];
  for (const r of env.rows) if (r.family !== familyOf(r.key)) errs.push(`family_mismatch:${r.key}:${r.family}`);
  return errs;
}
function checkBinding(env: any): string[] {
  const errs: string[] = [];
  if (!env.runId) errs.push("absent_runId");
  if (!env.invocationId) errs.push("absent_invocationId");
  if (env.rowCount !== 47) errs.push(`bad_rowCount:${env.rowCount}`);
  if (!env.subject || Object.keys(env.subject).length === 0) errs.push("absent_subject");
  return errs;
}
const cloneEnv = () => JSON.parse(JSON.stringify(runtimeEnvObj));
{ const e = cloneEnv(); e.rows[0].family = "Z";
  const errs = checkFamilies(e); push("X_family_mismatch", "family_mismatch", { ok: errs.length === 0, reasons: errs }); }
{ const e = cloneEnv(); e.runId = "";
  const errs = checkBinding(e); push("X_foreign_runId", "absent_runId", { ok: errs.length === 0, reasons: errs }); }
{ const e = cloneEnv(); e.subject = {};
  const errs = checkBinding(e); push("X_absent_subject", "absent_subject", { ok: errs.length === 0, reasons: errs }); }

const baseFamily = checkFamilies(runtimeEnvObj);
const baseBinding = checkBinding(runtimeEnvObj);

const base = compare(runtimeSet, baseSet);
const controlsOut = controls.map((c) => ({
  id: c.id,
  rejected: !c.result.ok,
  intendedMatched: c.result.reasons.some((r) => r.startsWith(c.expect) || r.includes(c.expect)),
  sample: c.result.reasons[0] ?? "",
}));
const allControlsOk = controlsOut.every((c) => c.rejected && c.intendedMatched);
const summary = {
  baseline: {
    ok: base.ok, matchedKeys: base.matchedKeys, fieldComparisons: base.fieldComparisons,
    perFamily: base.perFamily, oracleParseErrors: oracleParsed.errors,
    familyErrors: baseFamily, bindingErrors: baseBinding,
  },
  controls: controlsOut,
  allControlsOk,
  controlCount: controlsOut.length,
};
console.log(JSON.stringify(summary, null, 2));
if (!base.ok || !allControlsOk || baseFamily.length > 0 || baseBinding.length > 0) process.exit(1);
