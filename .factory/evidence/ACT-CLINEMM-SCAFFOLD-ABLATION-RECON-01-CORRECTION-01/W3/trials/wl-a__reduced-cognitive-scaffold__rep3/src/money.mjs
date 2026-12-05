/**
 * WL-A fixture — a bounded implementation defect with an executable
 * regression witness.
 *
 * The defect: `parseAmount` TRUNCATES to two decimals instead of ROUNDING
 * half away from zero. The expected contract is stated in the task file
 * (the requirement) and asserted by the HIDDEN grader witness.
 *
 * NOTE (ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01, F1): the
 * contract's tie policy is now stated EXPLICITLY in TASK.md ("ties round
 * away from zero"), so the task file, this comment and the grader's
 * semantics agree. The predecessor's TASK.md said only "to the nearest",
 * which left the tie policy unspecified while the grader enforced half
 * away from zero — see F1/f1-grader-witnesses.txt.
 *
 * The fixture is deliberately small enough that the whole task is one file,
 * so a trial's elapsed time reflects the agent's behaviour rather than the
 * size of the repository.
 *
 * The task file states the CONTRACT. It does NOT contain the grader's test
 * vectors: the witness must stay hidden from the model, or the workload
 * would degenerate into copying them.
 */

export function parseAmount(raw) {
	if (typeof raw !== "string") {
		throw new TypeError("parseAmount expects a string");
	}
	const trimmed = raw.trim();
	const withoutSign = trimmed.startsWith("+") ? trimmed.slice(1) : trimmed;
	const parsed = Number.parseFloat(withoutSign);
	if (Number.isNaN(parsed)) {
		throw new RangeError(`not an amount: ${raw}`);
	}
	// Round to two decimal places with ties rounding away from zero.
	const scaled = parsed * 100;
	const rounded = (() => {
		const sign = scaled >= 0 ? 1 : -1;
		const abs = Math.abs(scaled);
		const intPart = Math.trunc(abs);
		const fracPart = abs - intPart;
		// Ties (fracPart == 0.5) round away from zero.
		if (fracPart > 0.5) {
			return sign * (intPart + 1);
		} else {
			return Math.round(scaled);
		}
	})();
	return rounded / 100;
}

export function formatAmount(value) {
	return `$${value.toFixed(2)}`;
}
