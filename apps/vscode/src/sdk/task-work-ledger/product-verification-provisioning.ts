/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04 (DEV-04, W1/W2) — THE
 * PRODUCT PROVISIONING SEAM FOR PER-OBLIGATION EXECUTABLE VERIFICATION.
 *
 * THE DEFECT THIS REPAIRS (W0, measured)
 * --------------------------------------
 * `TWLExecutableVerificationAuthority` was threaded through the production
 * composition — `TWLSessionBindingOptions` -> `openTaskWorkLedgerForSession` ->
 * `TaskWorkLedgerCoordinator` — but NO production module ever constructed one.
 * The normal session therefore ran with `coordinator.executableVerification ===
 * undefined`, so an obligation committed at assurance `executable_verification`
 * had no authorized executable route at all: it failed closed (correct) and
 * could never be settled (the product feature did not exist).
 *
 * WHAT THIS MODULE IS
 * -------------------
 * A COMPOSITION, not a new authority. It builds the incumbent authority object
 * from facts the host already holds at the authoritative identity boundary:
 *
 *   - the incumbent execution facility (the same `CommandJobManager` the
 *     `run_commands` tool uses — never a privileged executor);
 *   - the authorized workspace root the host already admitted as the
 *     verification root;
 *   - the check definition admitted by `declareAuthorizedLocalCheck` (an
 *     in-process host capability object, so a look-alike literal cannot forge
 *     it).
 *
 * `checkFor(itemId)` answers from the SESSION'S OWN COMMITTED LEDGER — read
 * through the supplied accessor, which is the SAME registered binding the
 * verification dispatch and the ordinary-work admission consult. A model turn
 * can therefore never name a different check, a different working copy or a
 * different execution facility: it has no channel to any of them.
 *
 * FAIL CLOSED
 * -----------
 * Every missing premise yields `undefined` (no authority), which is exactly the
 * incumbent behaviour: the executable route stays unavailable instead of
 * silently falling back to an artifact observation or a semantic attestation.
 * A per-obligation answer is `null` when the committed ledger does not carry an
 * executable-verification obligation under a task that requires executable
 * qualification — the coordinator then refuses BEFORE opening a verification
 * request, so no item enters a window no host observation could close.
 */

import type { CommandJobManager } from "../command-job-manager"
import {
	TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	type TWLExecutableVerificationAuthority,
} from "./contracts"
import type { TWLSnapshotJson } from "./elm-bridge"
import { hasAuthorizedLocalCheckCapability, type TWLAuthorizedLocalCheck } from "./local-working-copy-qualification"

/**
 * The HOST facts the provisioning seam composes from.
 *
 * `readCommittedModel` is a live accessor, never a snapshot: applicability is
 * decided against the ledger as it is at the moment of the request, and a
 * session with no binding (or a disposed one) correctly yields no authority.
 *
 * `authorizedObligations` is the HOST's per-obligation authorization: each entry
 * relates ONE committed obligation identity to ITS OWN authorized predicate.
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (W1): the predecessor
 * carried a single task-level check and answered it for EVERY executable
 * obligation, so obligation identity was not predicate authorization.
 */
export interface TWLAuthorizedObligationPredicate {
	readonly itemId: string
	readonly check: TWLAuthorizedLocalCheck
}

export interface TWLProductExecutableVerificationInput {
	/** The AUTHORITATIVE session identity. */
	readonly sessionId: string
	/** The incumbent execution facility, or `undefined` when none was composed. */
	readonly manager: CommandJobManager | undefined
	/** The authorized verification working copy, or `undefined`. */
	readonly workspaceRoot: string | undefined
	/** The host-authorized predicates, one per NAMED obligation. */
	readonly authorizedObligations: readonly TWLAuthorizedObligationPredicate[]
	/** The session's OWN committed model, read lazily (may be `null`). */
	readonly readCommittedModel: () => TWLSnapshotJson | null
}

/**
 * Compose the per-obligation executable verification authority, or `undefined`.
 *
 * `undefined` is a genuine answer: this session has no authorized executable
 * route, and the incumbent fail-closed behaviour is preserved exactly.
 */
export function provisionProductExecutableVerification(
	input: TWLProductExecutableVerificationInput,
): TWLExecutableVerificationAuthority | undefined {
	const sessionId = input.sessionId.trim()
	if (sessionId.length === 0) return undefined
	const manager = input.manager
	if (manager === undefined) return undefined
	const workspaceRoot = (input.workspaceRoot ?? "").trim()
	if (workspaceRoot.length === 0) return undefined
	// A look-alike definition carries no host capability, so it creates no
	// authority at all. An unnamed obligation authorizes nothing either.
	const authorized: TWLAuthorizedObligationPredicate[] = []
	for (const entry of input.authorizedObligations) {
		const itemId = entry.itemId.trim()
		if (itemId.length === 0) continue
		if (!hasAuthorizedLocalCheckCapability(entry.check)) continue
		if (authorized.some((candidate) => candidate.itemId === itemId)) continue
		authorized.push(Object.freeze({ itemId, check: entry.check }))
	}
	// NO named obligation, NO authority: this session has no authorized
	// executable route, exactly as the incumbent fail-closed behaviour requires.
	if (authorized.length === 0) return undefined
	return Object.freeze({
		manager,
		workspaceRoot,
		checkFor(itemId: string): TWLAuthorizedLocalCheck | null {
			return resolveProductAuthorizedCheck(itemId, authorized, input.readCommittedModel)
		},
	})
}

/**
 * The PER-OBLIGATION answer: the predicate the host authorized FOR THIS
 * obligation, and only for an obligation the COMMITTED ledger says must be
 * established by executed behaviour.
 *
 * Held out of the returned object so the decision is one named, testable
 * function rather than an inline closure.
 */
function resolveProductAuthorizedCheck(
	itemId: string,
	authorized: readonly TWLAuthorizedObligationPredicate[],
	readCommittedModel: () => TWLSnapshotJson | null,
): TWLAuthorizedLocalCheck | null {
	const id = itemId.trim()
	if (id.length === 0) return null
	// OBLIGATION IDENTITY IS THE AUTHORIZATION. An obligation the host never
	// named receives no predicate, however executable its assurance is.
	const authorization = authorized.find((candidate) => candidate.itemId === id)
	if (authorization === undefined) return null
	const model = readCommittedModel()
	if (model === null) return null
	// The task-level requirement is HOST-OWNED and committed by the kernel. An
	// executable-verification obligation is admissible only under it, so its
	// absence means there is no such obligation to authorize.
	if (model.qualificationRequirement !== TWL_QUALIFICATION_EXECUTABLE_REQUIRED) return null
	const item = model.items.find((candidate) => candidate.itemId === id)
	if (item === undefined) return null
	// ACT-CLINEMM-DEV-02A-C2 (C2, W3.1/F04) introduced a DUAL-LABEL branch here:
	// it accepted `executable_verification` OR `host_verification`, on the stated
	// premise that "the compiled kernel NORMALIZES the class and persists the item
	// as `host_verification`".
	//
	// ACT-CLINEMM-DEV-02A-C4-C1 (W2/P04) NARROWS that branch to the executable
	// class, because the premise was MEASURED as stale and the second alternative
	// can never grant anything:
	//
	//   1. the current kernel PERSISTS the host-declared class. A real committed
	//      executable obligation reads `assuranceRequirement ===
	//      "executable_verification"` (measured by the retained restoration
	//      witnesses and by the C4-C1 authority-decoding suite), so the label the
	//      C2 branch was written to tolerate is not the label production produces;
	//
	//   2. the PRODUCTION DISPATCH never reaches this function with a
	//      host-verification obligation: `TaskWorkLedgerCoordinator.verifyItem`
	//      routes to the executable producer only when the COMMITTED class is
	//      `executable_verification`;
	//
	//   3. the BINDING boundary is strict. `bindObligationVerification` refuses
	//      any committed class other than `executable_verification` with
	//      `assurance_mismatch`, so a check resolved here for a host-verification
	//      obligation could never produce a receipt or a settlement.
	//
	// The branch therefore had NO authority effect and no supported historical
	// case behind it; keeping it made the RESOLUTION gate disagree with both the
	// dispatch and the BINDING gate. After the narrowing the three agree, and the
	// assurance LABEL is nowhere sufficient to obtain an executable producer: the
	// obligation must still be NAMED by the host in `authorized` (obligation
	// identity IS the authorization), the task must still carry the executable
	// qualification requirement, and the durable create-once record must still
	// match.
	if (item.assuranceRequirement !== TWL_ASSURANCE_EXECUTABLE_VERIFICATION) {
		return null
	}
	return authorization.check
}
