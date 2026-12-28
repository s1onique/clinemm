/**
 * ACT-CLINEMM-ACE-02-C3 — W3b DECLARED SELF-QUALIFICATION CHILD.
 *
 * THIS IS NOT THE COMPILED DAFNY ORACLE AND NOT A PRODUCTION CAPTURE.
 *
 * It exists only to qualify the STRICT COMPARATOR's positive path and its
 * intended-cause controls non-vacuously: a real child process with a real
 * observed exit status, a single complete emission and a real output digest.
 * The evidence it emits is the bounded five-key ACE-02-C2 roster, so the
 * comparator's admission path is exercised without pretending that the
 * eighteen-family ACE-02-C3 roster was captured.
 *
 * Usage: bun ace02c3.selfqual.child.ts oracle|runtime
 */
const mode = process.argv[2];

const ORACLE_ROWS = [
	"P01|v1=allow/host_mode_safe_only_rule|dispatch=dispatch",
	"N04Q1|lossy=ask/host_mode_all_argv_projection_indeterminate|deny=deny/host_hard_deny",
	"Q3|same=dispatch|duplicate=refuse|prepareFail=refuse|ask=refuse",
	"F01|complete=complete|noFacts=incomplete|Rcausal=1|Runcausal=0",
	"P04|all=true|partial=false",
];

const RUNTIME_ROWS = [
	'{"key":"P01","fields":{"v1":"allow/host_mode_safe_only_rule","dispatch":"dispatch"}}',
	'{"key":"N04Q1","fields":{"lossy":"ask/host_mode_all_argv_projection_indeterminate","deny":"deny/host_hard_deny"}}',
	'{"key":"Q3","fields":{"same":"dispatch","duplicate":"refuse","prepareFail":"refuse","ask":"refuse"}}',
	'{"key":"F01","fields":{"complete":"complete","noFacts":"incomplete","Rcausal":"1","Runcausal":"0"}}',
	'{"key":"P04","fields":{"all":"true","partial":"false"}}',
];

if (mode === "oracle") {
	process.stdout.write(`${ORACLE_ROWS.join("\n")}\n`);
	process.exit(0);
}
if (mode === "runtime") {
	process.stdout.write(`${RUNTIME_ROWS.join("\n")}\n`);
	process.exit(0);
}
process.stderr.write("unknown mode\n");
process.exit(2);
