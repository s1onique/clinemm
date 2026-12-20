/**
 * ACT-CLINEMM-VE-BRQ-03 — BASELINE-RELATIVE QUALIFICATION: AUTHORITATIVE STRUCTURED
 * PAIRED EVIDENCE PRODUCTION.
 *
 * WHAT THIS IS
 * ------------
 * The production-side EVIDENCE PRODUCER BOUNDARY the already-qualified pure Dafny
 * model (BRQ-02-C1, tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy)
 * presupposes. It turns the incumbent committed-subject producer's raw structured
 * result artifact into a VALIDATED, HOST-BOUND, PER-CASE observation, and admits an
 * ordered BASELINE/SUBJECT pair as EVIDENCE INPUT:
 *
 *   host-selected committed baseline revision
 *     -> incumbent committed-subject producer / actual Bun runner
 *     -> bounded structured observation extraction (this module)
 *     -> validated, host-anchored baseline observation
 *     -> host establishment of baseline epoch + authoritative required inventory
 *     -> explicit comparison authorization for a distinct candidate/evaluation
 *     -> incumbent committed-subject producer / actual Bun runner
 *     -> validated, host-anchored candidate observation
 *     -> paired observation admission / typed formal-input handoff
 *
 * WHAT THIS IS NOT
 * ----------------
 *   - NOT a verdict and NOT qualification credit. An admitted pair is not a
 *     BASELINE_PRESERVED / REGRESSION / PASS result and settles nothing. The
 *     comparison/credit relation, the ledger-facing consumer and canonical production
 *     qualification belong to BRQ-04.
 *   - NOT a change to the ABSOLUTE verification route. The incumbent
 *     runCommittedSubjectQualification and validateCommittedSubjectQualificationEvidence
 *     semantics are untouched: a completed failure stays non-pass, and this module
 *     never emits an absolute-pass receipt.
 *   - NOT a general JUnit library, a persistent authority framework, a runner
 *     abstraction layer or a sandbox architecture. ONE bounded family: the pinned
 *     Bun junit reporter output for one host-selected committed-subject Bun test
 *     selection, observed through the incumbent producer.
 *   - NOT an authenticity claim beyond its assurance class (see ASSURANCE DOMAIN).
 *
 * ASSURANCE DOMAIN (explicit, bounded) — LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION
 * -------------------------------------------------------------------------------------------
 *   - the extension-host process observes the runner's terminal state through the
 *     incumbent CommandJobManager;
 *   - the host reads the manifest and artifact bytes ITSELF and records their SHA-256
 *     in an in-process anchor registry (a capped, run-scoped capability);
 *   - the committed subject is materialized by the incumbent producer and conserved
 *     across the execution window (ENDPOINT comparison only);
 *   - the check definition, executable digest and selection are host-owned.
 *
 * NOT established (recorded on every admitted record):
 *   - the JUnit artifact is written by the RUNNER while executing WORKLOAD code; a
 *     workload that writes the report path itself is not distinguishable here, so
 *     report PROVENANCE is not authenticated;
 *   - OS/process isolation, network enforcement and continuous (non-endpoint)
 *     integrity are NOT established by the incumbent producer and are not claimed;
 *   - the anchor registry is in-process and run-scoped: durable cross-restart
 *     integrity, persistence and real effect-time linearization are NOT established.
 *
 * TERMINAL RULE (bounded Bun family policy, not a universal runner law)
 * ---------------------------------------------------------------------
 *   - actual host-observed exit 0 AND a complete non-empty all-executed/all-pass
 *     observation -> completed_all_pass;
 *   - actual host-observed exit 1 AND corroborated as a TEST FAILURE (>= 1 executed
 *     failing case, no error case, no unexecuted case) -> completed_with_failures;
 *   - anything else (other exit codes, signal, timeout, cancellation, missing or
 *     malformed report, contradictory counts, setup/import error) -> REFUSED.
 */

import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, resolve, sep } from "node:path"

import type { CommandJobManager } from "../command-job-manager"
import {
	type CommittedSubjectCheckDefinition,
	type CommittedSubjectEvidenceArtifact,
	type CommittedSubjectEvidenceManifest,
	type CommittedSubjectQualificationResult,
	canonicalJson,
	computeCommittedSubjectCheckDefinitionDigest,
	inspectEvidenceManifestShape,
	runCommittedSubjectQualification,
} from "./committed-subject-qualification"

/** Deep-freeze a value so a returned view can never mutate host-owned storage. */
function deepFreeze<T>(value: T): T {
	if (value === null || typeof value !== "object") return value
	if (Object.isFrozen(value)) return value
	Object.freeze(value)
	if (Array.isArray(value)) {
		for (const item of value) deepFreeze(item)
	} else {
		const record = value as Record<string, unknown>
		for (const key of Object.keys(record)) deepFreeze(record[key])
	}
	return value
}

/** Deep-copy a plain record/array so owned state is independent of caller input. */
function deepClone<T>(value: T): T {
	if (value === null || typeof value !== "object") return value
	if (Array.isArray(value)) return value.map((item) => deepClone(item)) as unknown as T
	const source = value as Record<string, unknown>
	const copy: Record<string, unknown> = {}
	for (const key of Object.keys(source)) copy[key] = deepClone(source[key])
	return copy as T
}

/**
 * Deterministic canonical form for comparing a caller-supplied binding against the
 * host-owned canonical record. Undefined optional fields are omitted so a legitimate
 * reconstructed object compares equal, while any changed value fails.
 */
function stableCanonical(value: unknown): string {
	if (value === null) return "null"
	if (typeof value !== "object") return JSON.stringify(value) ?? "null"
	if (Array.isArray(value)) return `[${value.map((item) => stableCanonical(item)).join(",")}]`
	const record = value as Record<string, unknown>
	const keys = Object.keys(record)
		.filter((key) => record[key] !== undefined)
		.sort()
	return `{${keys.map((key) => `${JSON.stringify(key)}:${stableCanonical(record[key])}`).join(",")}}`
}

/** The observation record schema. One versioned shape, never a configuration language. */
export const BRO_OBSERVATION_SCHEMA = "clinemm.baseline-relative-observation.v1"

/**
 * The frozen observation policy revision.
 *
 * It is part of every observation identity and of every comparison authorization, so a
 * policy change is a DISTINCT authorized identity rather than a mutable caller option.
 */
export const BRO_OBSERVATION_POLICY_REVISION = "clinemm.baseline-relative-observation.policy.v1"

/** The ONE assurance class this producer boundary admits. */
export const BRO_ASSURANCE_CLASS = "LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION" as const

/** Bounded extraction limits. Exceeding any of them REFUSES; nothing is truncated into validity. */
export const BRO_MAX_REPORT_BYTES = 8 * 1024 * 1024
export const BRO_MAX_ELEMENTS = 20_000
export const BRO_MAX_DEPTH = 16
export const BRO_MAX_CASES = 2_000
export const BRO_MAX_NAME_CHARS = 400
export const BRO_MAX_FILE_PATH_CHARS = 400
export const BRO_MAX_ATTRIBUTE_VALUE_CHARS = 16_384
export const BRO_MAX_FAILURE_MESSAGE_CHARS = 2_000

/** The role an observation plays in one ordered pair. */
export type BroObservationRole = "baseline" | "subject"

/** The two admitted completion classes. BOTH are evidence; NEITHER is credit. */
export type BroObservationCompletion = "completed_all_pass" | "completed_with_failures"

/** Per-case terminal outcome. skip and error are representable and never admitted as evidence rows. */
export type BroCaseOutcome = "pass" | "fail" | "skip" | "error"

/** Why a failure signature could not be derived deterministically. */
export type BroFailureSignatureUnknownReason =
	| "failure_element_absent"
	| "failure_message_absent"
	| "failure_message_over_bound"
	| "failure_message_unusable"

/**
 * A bounded, deterministic failure signature.
 *
 * known carries a canonical digest of the ONLY stable fields the pinned reporter emits
 * for a completed failing case: the failure element's `type` attribute and its
 * normalized `message` attribute. The element BODY (which carries file:line positions)
 * and every volatile field (time, line, hostname) are EXCLUDED. unknown is never
 * forced equal or unequal to anything. No raw failure text is stored in the observation.
 */
export type BroFailureSignature =
	| { readonly kind: "known"; readonly type: string; readonly digest: string }
	| { readonly kind: "unknown"; readonly reason: BroFailureSignatureUnknownReason }

/**
 * The canonical identity of one test case.
 *
 * file is the repository-relative test file; suitePath is the describe hierarchy
 * outermost-first; name is the logical case name (for a parameterized case the pinned
 * runner already encodes the parameter identity in the name, e.g. `param 1`). Absolute
 * disposable paths, timestamps, execution order and line numbers are NOT identity.
 */
export interface BroCaseIdentity {
	readonly file: string
	readonly suitePath: readonly string[]
	readonly name: string
}

/** One normalized case row of an observation. */
export interface BroCaseObservationRow {
	/** Canonical key digest of identity. */
	readonly key: string
	readonly identity: BroCaseIdentity
	readonly outcome: "pass" | "fail"
	readonly failure: BroFailureSignature | null
}

/** Observed case counts of a parsed report. */
export interface BroCaseCounts {
	readonly pass: number
	readonly fail: number
	readonly skip: number
	readonly error: number
}

/** What one file-level suite DECLARED. */
export interface BroReportedFile {
	readonly file: string
	readonly tests: number
	readonly failures: number
	readonly skipped: number
}

/** A parsed, self-consistent structured report. */
export interface BroStructuredReport {
	readonly files: readonly BroReportedFile[]
	readonly declared: { readonly tests: number; readonly failures: number; readonly skipped: number }
	readonly observed: BroCaseCounts
	readonly cases: readonly BroCaseObservationRow[]
}

/** Why a structured report was refused. Every code is bounded and closed. */
export type BroExtractionRefusalReason =
	| "report_bytes_over_bound"
	| "report_not_well_formed"
	| "report_root_unsupported"
	| "report_depth_over_bound"
	| "report_element_count_over_bound"
	| "report_case_count_over_bound"
	| "report_attribute_value_over_bound"
	| "report_attribute_absent"
	| "report_attribute_unusable"
	| "report_element_unsupported"
	| "report_no_cases"
	| "report_file_path_unusable"
	| "report_case_name_unusable"
	| "report_case_classname_absent"
	| "report_suite_hierarchy_inconsistent"
	| "report_case_hierarchy_inconsistent"
	| "report_case_outcome_ambiguous"
	| "report_counts_inconsistent"
	| "report_case_identity_duplicate"
	| "report_selection_mismatch"

/** The extraction outcome. A refusal is a closed, typed answer — never a partial report. */
export type BroStructuredExtraction =
	| { readonly kind: "extracted"; readonly report: BroStructuredReport }
	| { readonly kind: "refused"; readonly reason: BroExtractionRefusalReason; readonly detail: string }

interface BroRefusal {
	readonly reason: BroExtractionRefusalReason
	readonly detail: string
}

/** One parsed element of the bounded document tree. */
interface BroXmlElement {
	readonly name: string
	readonly attributes: ReadonlyMap<string, string>
	readonly children: BroXmlElement[]
}

/**
 * Decode the five predefined XML entities plus numeric character references.
 *
 * The SAME convention the incumbent committed-subject scanner uses; a malformed
 * reference makes the whole document unparseable.
 */
function decodeXmlAttribute(raw: string): string | null {
	let decoded = ""
	let index = 0
	while (index < raw.length) {
		const ampersand = raw.indexOf("&", index)
		if (ampersand === -1) {
			decoded += raw.slice(index)
			break
		}
		decoded += raw.slice(index, ampersand)
		const semicolon = raw.indexOf(";", ampersand)
		if (semicolon === -1) return null
		const entity = raw.slice(ampersand + 1, semicolon)
		const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
		if (entity in named) {
			decoded += named[entity]
		} else if (/^#\d+$/.test(entity)) {
			decoded += String.fromCodePoint(Number(entity.slice(1)))
		} else if (/^#x[0-9a-fA-F]+$/.test(entity)) {
			decoded += String.fromCodePoint(Number.parseInt(entity.slice(2), 16))
		} else {
			return null
		}
		index = semicolon + 1
	}
	return decoded
}

type BroXmlScan = { readonly kind: "tree"; readonly root: BroXmlElement } | ({ readonly kind: "refused" } & BroRefusal)

function refuseBroXml(reason: BroExtractionRefusalReason, detail: string): BroXmlScan {
	return { kind: "refused", reason, detail }
}

/**
 * Scan the report as a DOCUMENT TREE, not as a bag of strings.
 *
 * Mirrors the incumbent committed-subject scanner's well-formedness rules (one root
 * element, balanced nesting, quoted attributes, no DTD/comments/CDATA, whitespace-only
 * outside the root) and adds the bounds this boundary requires: depth, element count
 * and attribute-value length. Any violation refuses the WHOLE document, so an
 * unsupported structure can never yield a partially-valid observation.
 *
 * The report is untrusted data. Nothing here resolves external entities, fetches
 * anything or interprets element text.
 */
function scanBroXmlDocument(xml: string): BroXmlScan {
	const state: { refusal: BroRefusal | null } = { refusal: null }
	let index = 0
	let elementCount = 0
	let root: BroXmlElement | null = null
	const stack: BroXmlElement[] = []
	const fail = (reason: BroExtractionRefusalReason, detail: string): void => {
		state.refusal = { reason, detail }
	}
	while (index < xml.length && state.refusal === null) {
		const lessThan = xml.indexOf("<", index)
		if (lessThan === -1) {
			const trailing = xml.slice(index)
			if (stack.length === 0 && trailing.trim().length !== 0) {
				fail("report_not_well_formed", "text outside the root element")
			}
			break
		}
		const text = xml.slice(index, lessThan)
		if (stack.length === 0 && text.trim().length !== 0) {
			fail("report_not_well_formed", "text outside the root element")
			break
		}
		if (xml.startsWith("<?", lessThan)) {
			const end = xml.indexOf("?>", lessThan)
			if (end === -1 || elementCount !== 0) {
				fail("report_not_well_formed", "unusable processing instruction")
				break
			}
			index = end + 2
			continue
		}
		if (xml.startsWith("<!", lessThan)) {
			fail("report_not_well_formed", "declaration, comment or CDATA is unsupported")
			break
		}
		let cursor = lessThan + 1
		const closing = xml[cursor] === "/"
		if (closing) cursor += 1
		const name = /^[A-Za-z_][\w.-]*/.exec(xml.slice(cursor))?.[0]
		if (name === undefined) {
			fail("report_not_well_formed", "unparseable element name")
			break
		}
		cursor += name.length
		const attributes = new Map<string, string>()
		let selfClosing = false
		for (;;) {
			cursor += /^\s*/.exec(xml.slice(cursor))?.[0].length ?? 0
			if (cursor >= xml.length) {
				fail("report_not_well_formed", "unterminated element")
				break
			}
			if (xml[cursor] === ">") {
				cursor += 1
				break
			}
			if (closing) {
				fail("report_not_well_formed", "attributes on a closing tag")
				break
			}
			if (xml[cursor] === "/" && xml[cursor + 1] === ">") {
				cursor += 2
				selfClosing = true
				break
			}
			const attribute = /^([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(xml.slice(cursor))
			if (attribute === null) {
				fail("report_not_well_formed", "unparseable attribute")
				break
			}
			const value = decodeXmlAttribute(attribute[2] ?? attribute[3] ?? "")
			if (value === null) {
				fail("report_not_well_formed", "undecodable attribute value")
				break
			}
			if (attributes.has(attribute[1])) {
				fail("report_not_well_formed", "duplicate attribute")
				break
			}
			if (value.length > BRO_MAX_ATTRIBUTE_VALUE_CHARS) {
				fail(
					"report_attribute_value_over_bound",
					`attribute ${attribute[1]} exceeds ${BRO_MAX_ATTRIBUTE_VALUE_CHARS} characters`,
				)
				break
			}
			attributes.set(attribute[1], value)
			cursor += attribute[0].length
		}
		if (state.refusal !== null) break
		index = cursor
		if (closing) {
			const open = stack.pop()
			if (open === undefined || open.name !== name) {
				fail("report_not_well_formed", "unbalanced closing tag")
				break
			}
			continue
		}
		elementCount += 1
		if (elementCount > BRO_MAX_ELEMENTS) {
			fail("report_element_count_over_bound", `${elementCount} elements`)
			break
		}
		if (stack.length + 1 > BRO_MAX_DEPTH) {
			fail("report_depth_over_bound", `depth ${stack.length + 1}`)
			break
		}
		const element: BroXmlElement = { name, attributes, children: [] }
		if (stack.length === 0) {
			if (root !== null) {
				fail("report_not_well_formed", "multiple roots")
				break
			}
			root = element
		} else {
			stack[stack.length - 1].children.push(element)
		}
		if (!selfClosing) stack.push(element)
	}
	if (state.refusal !== null) return { kind: "refused", reason: state.refusal.reason, detail: state.refusal.detail }
	if (stack.length !== 0) return refuseBroXml("report_not_well_formed", "unterminated element")
	if (root === null) return refuseBroXml("report_not_well_formed", "no root element")
	return { kind: "tree", root }
}

/** Read a non-negative integer attribute, or a refusal when it is absent/malformed. */
function requireIntegerAttribute(attributes: ReadonlyMap<string, string>, name: string): { readonly value: number } | BroRefusal {
	const raw = attributes.get(name)
	if (raw === undefined) return { reason: "report_attribute_absent", detail: `${name} absent` }
	const value = Number(raw)
	if (!Number.isInteger(value) || value < 0) return { reason: "report_attribute_unusable", detail: `${name}=${raw}` }
	return { value }
}

function isRefusal(value: { readonly value: number } | BroRefusal): value is BroRefusal {
	return (value as BroRefusal).reason !== undefined
}

function sha256Hex(input: string | Uint8Array): string {
	return createHash("sha256").update(input).digest("hex")
}

/**
 * The canonical key of a case identity.
 *
 * A STRUCTURED canonical encoding (canonical JSON of the exact structured identity),
 * never delimiter concatenation, so no two distinct identities can collide by spelling
 * and no spelling ambiguity can merge two cases.
 */
export function canonicalBroCaseKey(identity: BroCaseIdentity): string {
	return sha256Hex(canonicalJson({ file: identity.file, name: identity.name, suitePath: [...identity.suitePath] }))
}

/**
 * Normalize a reported test-file path.
 *
 * The pinned runner reports repository-relative paths (`test/calc.test.ts`) and the
 * check definition keeps normalized repository-relative selection entries, so
 * comparison happens on ONE canonical spelling. Anything that is not a bounded
 * repository-relative path is UNUSABLE rather than normalized into shape.
 */
function normalizeReportedFilePath(raw: string): string | null {
	const normalized = raw.replace(/^\.\//, "")
	if (normalized.length === 0 || normalized.length > BRO_MAX_FILE_PATH_CHARS) return null
	if (normalized.includes("\0") || normalized.includes("\\")) return null
	if (normalized.startsWith("/") || normalized.startsWith("-")) return null
	if (normalized.split("/").includes("..")) return null
	if (normalized.split("/").some((segment) => segment.length === 0)) return null
	return normalized
}

/**
 * The ANSI escape sequence matcher, built from a char code so the source carries no
 * literal control character. Failure text is normalized before it is hashed.
 */
const ANSI_ESCAPE_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, "g")

/** Strip ANSI escapes, unify line endings and trailing whitespace. Deterministic. */
function normalizeFailureMessage(raw: string): string {
	return raw
		.replace(ANSI_ESCAPE_PATTERN, "")
		.replace(/\r\n?/g, "\n")
		.split("\n")
		.map((line) => line.replace(/[ \t]+$/, ""))
		.join("\n")
		.replace(/\n+$/, "")
}

/**
 * Derive the bounded failure signature from the case's OWN failure element.
 *
 * Only the failure element associated with THIS case is consulted. Unknown stays
 * UNKNOWN: an absent, oversized or otherwise unusable message never becomes an empty
 * signature that would compare equal to another unknown one.
 */
function deriveFailureSignature(failureElement: BroXmlElement | null): BroFailureSignature {
	if (failureElement === null) return { kind: "unknown", reason: "failure_element_absent" }
	const message = failureElement.attributes.get("message")
	if (message === undefined) return { kind: "unknown", reason: "failure_message_absent" }
	const normalized = normalizeFailureMessage(message)
	if (normalized.length === 0) return { kind: "unknown", reason: "failure_message_unusable" }
	if (normalized.length > BRO_MAX_FAILURE_MESSAGE_CHARS) {
		return { kind: "unknown", reason: "failure_message_over_bound" }
	}
	const type = failureElement.attributes.get("type")
	const boundedType = type !== undefined && type.length > 0 && type.length <= BRO_MAX_NAME_CHARS ? type : "UNSPECIFIED"
	return {
		kind: "known",
		type: boundedType,
		digest: sha256Hex(canonicalJson({ message: normalized, type: boundedType })),
	}
}

/**
 * EXTRACT a bounded, structured, PER-CASE observation from the pinned Bun junit report.
 *
 * The report structure this understands is the one the pinned runner actually emits:
 *
 *   <testsuites tests failures skipped assertions>
 *     <testsuite name=FILE file=FILE tests failures skipped assertions>
 *       <testsuite name=DESCRIBE file=FILE line tests failures skipped>   (nested, optional)
 *         <testcase name classname file line assertions>
 *           <failure type message>BODY</failure> | <skipped/> | <error/>
 *
 * Case association is STRUCTURAL: a case's failure/skip/error child is the child of
 * THAT testcase element, and its describe hierarchy is the nesting of testsuite
 * elements around it. Flat arrays of names and messages are never paired by index.
 *
 * Every count is corroborated across suites and leaves, and the reported files must
 * be EXACTLY the authorized selection. Anything unrecognised refuses the report.
 */
export function extractBunJunitObservation(input: {
	readonly xml: string
	readonly selection: readonly string[]
}): BroStructuredExtraction {
	if (Buffer.byteLength(input.xml, "utf8") > BRO_MAX_REPORT_BYTES) {
		return { kind: "refused", reason: "report_bytes_over_bound", detail: `${Buffer.byteLength(input.xml, "utf8")} bytes` }
	}
	const scan = scanBroXmlDocument(input.xml)
	if (scan.kind === "refused") return { kind: "refused", reason: scan.reason, detail: scan.detail }
	const root = scan.root
	if (root.name !== "testsuites") {
		return { kind: "refused", reason: "report_root_unsupported", detail: root.name }
	}
	const authorizedSelection = new Set(input.selection.map((entry) => entry.replace(/^\.\//, "")))
	const rootTests = requireIntegerAttribute(root.attributes, "tests")
	if (isRefusal(rootTests))
		return { kind: "refused", reason: rootTests.reason, detail: `testsuites/tests: ${rootTests.detail}` }
	const rootFailures = requireIntegerAttribute(root.attributes, "failures")
	if (isRefusal(rootFailures))
		return { kind: "refused", reason: rootFailures.reason, detail: `testsuites/failures: ${rootFailures.detail}` }
	const rootSkipped = requireIntegerAttribute(root.attributes, "skipped")
	if (isRefusal(rootSkipped))
		return { kind: "refused", reason: rootSkipped.reason, detail: `testsuites/skipped: ${rootSkipped.detail}` }

	const casesByKey = new Map<string, BroCaseObservationRow>()
	const notExecuted: { key: string; identity: BroCaseIdentity; outcome: BroCaseOutcome }[] = []
	const files: BroReportedFile[] = []
	let failure: BroRefusal | null = null
	let seenCases = 0
	/** Every case key seen, so uniqueness is enforced across EXECUTED and NON-EXECUTED cases alike. */
	const seenKeys = new Set<string>()

	const visitFileSuite = (fileSuite: BroXmlElement): void => {
		const rawFile = fileSuite.attributes.get("file")
		if (rawFile === undefined) {
			failure = { reason: "report_attribute_absent", detail: "testsuite/file absent" }
			return
		}
		const file = normalizeReportedFilePath(rawFile)
		if (file === null) {
			failure = { reason: "report_file_path_unusable", detail: rawFile.slice(0, 80) }
			return
		}
		if (!authorizedSelection.has(file)) {
			failure = { reason: "report_selection_mismatch", detail: `reported file not authorized: ${file}` }
			return
		}
		if (files.some((entry) => entry.file === file)) {
			failure = { reason: "report_counts_inconsistent", detail: `duplicate file suite: ${file}` }
			return
		}
		const suiteTests = requireIntegerAttribute(fileSuite.attributes, "tests")
		if (isRefusal(suiteTests)) {
			failure = { reason: suiteTests.reason, detail: `testsuite/tests: ${suiteTests.detail}` }
			return
		}
		const suiteFailures = requireIntegerAttribute(fileSuite.attributes, "failures")
		if (isRefusal(suiteFailures)) {
			failure = { reason: suiteFailures.reason, detail: `testsuite/failures: ${suiteFailures.detail}` }
			return
		}
		const suiteSkipped = requireIntegerAttribute(fileSuite.attributes, "skipped")
		if (isRefusal(suiteSkipped)) {
			failure = { reason: suiteSkipped.reason, detail: `testsuite/skipped: ${suiteSkipped.detail}` }
			return
		}
		const tally = { tests: 0, failures: 0, skipped: 0 }
		visitSuiteChildren(fileSuite, file, [], tally)
		if (failure !== null) return
		if (tally.tests !== suiteTests.value || tally.failures !== suiteFailures.value || tally.skipped !== suiteSkipped.value) {
			failure = {
				reason: "report_counts_inconsistent",
				detail: `testsuite ${file} declares tests=${suiteTests.value} failures=${suiteFailures.value} skipped=${suiteSkipped.value} but contains tests=${tally.tests} failures=${tally.failures} skipped=${tally.skipped}`,
			}
			return
		}
		files.push({ file, tests: suiteTests.value, failures: suiteFailures.value, skipped: suiteSkipped.value })
	}

	const visitSuiteChildren = (
		suite: BroXmlElement,
		file: string,
		suitePath: readonly string[],
		tally: { tests: number; failures: number; skipped: number },
	): void => {
		for (const child of suite.children) {
			if (failure !== null) return
			if (child.name === "testsuite") {
				const name = child.attributes.get("name")
				if (name === undefined || name.length === 0 || name.length > BRO_MAX_NAME_CHARS) {
					failure = { reason: "report_suite_hierarchy_inconsistent", detail: "nested testsuite name unusable" }
					return
				}
				const nestedFile = child.attributes.get("file")
				if (nestedFile !== undefined) {
					const normalizedNested = normalizeReportedFilePath(nestedFile)
					if (normalizedNested !== file) {
						failure = {
							reason: "report_suite_hierarchy_inconsistent",
							detail: `nested testsuite ${name} belongs to ${nestedFile}`,
						}
						return
					}
				}
				const nestedPath = [...suitePath, name]
				const nestedTally = { tests: 0, failures: 0, skipped: 0 }
				visitSuiteChildren(child, file, nestedPath, nestedTally)
				if (failure !== null) return
				for (const countName of ["tests", "failures", "skipped"] as const) {
					const declared = requireIntegerAttribute(child.attributes, countName)
					if (isRefusal(declared)) {
						failure = { reason: declared.reason, detail: `nested testsuite ${name}/${countName}: ${declared.detail}` }
						return
					}
					if (declared.value !== nestedTally[countName]) {
						failure = {
							reason: "report_counts_inconsistent",
							detail: `nested testsuite ${[...nestedPath].join(" > ")} declares ${countName}=${declared.value} but contains ${nestedTally[countName]}`,
						}
						return
					}
				}
				tally.tests += nestedTally.tests
				tally.failures += nestedTally.failures
				tally.skipped += nestedTally.skipped
				continue
			}
			if (child.name !== "testcase") {
				failure = { reason: "report_element_unsupported", detail: `testsuite child ${child.name}` }
				return
			}
			const outcome = readCaseOutcome(child)
			if (outcome.kind === "refused") {
				failure = { reason: outcome.reason, detail: outcome.detail }
				return
			}
			const name = child.attributes.get("name")
			if (name === undefined || name.length === 0 || name.length > BRO_MAX_NAME_CHARS) {
				failure = { reason: "report_case_name_unusable", detail: "testcase name missing or unusable" }
				return
			}
			const classname = child.attributes.get("classname")
			if (classname === undefined) {
				failure = { reason: "report_case_classname_absent", detail: `testcase ${name}` }
				return
			}
			// The reporter spells the describe hierarchy REVERSED in classname; the
			// structural nesting is authoritative and the spelling must agree.
			const expectedClassname = [...suitePath].reverse().join(" > ")
			if (classname !== expectedClassname) {
				failure = {
					reason: "report_suite_hierarchy_inconsistent",
					detail: `testcase ${name} classname=${JSON.stringify(classname)} disagrees with structural hierarchy ${JSON.stringify(expectedClassname)}`,
				}
				return
			}
			const caseFileRaw = child.attributes.get("file")
			if (caseFileRaw !== undefined) {
				const caseFile = normalizeReportedFilePath(caseFileRaw)
				if (caseFile !== file) {
					failure = { reason: "report_case_hierarchy_inconsistent", detail: `testcase ${name} file=${caseFileRaw}` }
					return
				}
			}
			seenCases += 1
			if (seenCases > BRO_MAX_CASES) {
				failure = { reason: "report_case_count_over_bound", detail: `${seenCases} cases` }
				return
			}
			const identity: BroCaseIdentity = { file, suitePath: [...suitePath], name }
			const key = canonicalBroCaseKey(identity)
			if (seenKeys.has(key)) {
				failure = {
					reason: "report_case_identity_duplicate",
					detail: `duplicate case identity ${file} :: ${[...suitePath, name].join(" > ")}`,
				}
				return
			}
			seenKeys.add(key)
			tally.tests += 1
			if (outcome.outcome === "fail") tally.failures += 1
			if (outcome.outcome === "skip") tally.skipped += 1
			if (outcome.outcome === "pass" || outcome.outcome === "fail") {
				casesByKey.set(key, {
					key,
					identity,
					outcome: outcome.outcome,
					failure: outcome.outcome === "fail" ? outcome.signature : null,
				})
			} else {
				// skip / error cases are REPRESENTABLE but never admitted as evidence
				// rows: they did not execute, or the runner reported a non-test error.
				notExecuted.push({ key, identity, outcome: outcome.outcome })
			}
		}
	}

	const fileSuites = root.children.filter((child) => child.name === "testsuite")
	if (fileSuites.length !== root.children.length) {
		const unexpected = root.children.find((child) => child.name !== "testsuite")
		return {
			kind: "refused",
			reason: "report_element_unsupported",
			detail: `testsuites child ${unexpected?.name ?? "unknown"}`,
		}
	}
	for (const fileSuite of fileSuites) {
		visitFileSuite(fileSuite)
		if (failure !== null) break
	}
	const failureValue = failure as BroRefusal | null
	if (failureValue !== null) return { kind: "refused", reason: failureValue.reason, detail: failureValue.detail }

	const observed: BroCaseCounts = {
		pass: [...casesByKey.values()].filter((row) => row.outcome === "pass").length,
		fail: [...casesByKey.values()].filter((row) => row.outcome === "fail").length,
		skip: notExecuted.filter((entry) => entry.outcome === "skip").length,
		error: notExecuted.filter((entry) => entry.outcome === "error").length,
	}
	const countedCases = observed.pass + observed.fail + observed.skip + observed.error
	if (countedCases !== rootTests.value || observed.fail !== rootFailures.value || observed.skip !== rootSkipped.value) {
		return {
			kind: "refused",
			reason: "report_counts_inconsistent",
			detail: `testsuites declares tests=${rootTests.value} failures=${rootFailures.value} skipped=${rootSkipped.value} but elements yield tests=${countedCases} failures=${observed.fail} skipped=${observed.skip} errors=${observed.error}`,
		}
	}
	const declaredErrors = root.attributes.get("errors")
	if (declaredErrors !== undefined && Number(declaredErrors) !== observed.error) {
		return {
			kind: "refused",
			reason: "report_counts_inconsistent",
			detail: `testsuites/errors=${declaredErrors} but elements yield ${observed.error}`,
		}
	}
	const reportedFiles = new Set(files.map((entry) => entry.file))
	for (const authorized of authorizedSelection) {
		if (!reportedFiles.has(authorized)) {
			return {
				kind: "refused",
				reason: "report_selection_mismatch",
				detail: `authorized selection not reported: ${authorized}`,
			}
		}
	}
	if (countedCases === 0) return { kind: "refused", reason: "report_no_cases", detail: "the report contains no test cases" }
	const cases = [...casesByKey.values()].sort((left, right) => (left.key < right.key ? -1 : left.key > right.key ? 1 : 0))
	return {
		kind: "extracted",
		report: {
			files: [...files].sort((left, right) => (left.file < right.file ? -1 : left.file > right.file ? 1 : 0)),
			declared: { tests: rootTests.value, failures: rootFailures.value, skipped: rootSkipped.value },
			observed,
			cases,
		},
	}
}

type BroCaseOutcomeRead =
	| {
			readonly kind: "read"
			readonly outcome: BroCaseOutcome
			readonly signature: BroFailureSignature
	  }
	| { readonly kind: "refused"; readonly reason: BroExtractionRefusalReason; readonly detail: string }

/**
 * Read the association between a testcase element and its OWN outcome child.
 *
 * The pinned reporter emits at most ONE outcome child per testcase. Two outcome
 * children (or an outcome child plus anything else) is an AMBIGUOUS case and refuses
 * the report rather than guessing which one describes the case.
 */
function readCaseOutcome(testcase: BroXmlElement): BroCaseOutcomeRead {
	if (testcase.children.length > 1) {
		return {
			kind: "refused",
			reason: "report_case_outcome_ambiguous",
			detail: `testcase ${testcase.attributes.get("name") ?? "?"} has ${testcase.children.length} outcome children`,
		}
	}
	const child = testcase.children[0]
	if (child === undefined)
		return { kind: "read", outcome: "pass", signature: { kind: "unknown", reason: "failure_element_absent" } }
	if (child.name === "failure") {
		return { kind: "read", outcome: "fail", signature: deriveFailureSignature(child) }
	}
	if (child.name === "error")
		return { kind: "read", outcome: "error", signature: { kind: "unknown", reason: "failure_element_absent" } }
	if (child.name === "skipped")
		return { kind: "read", outcome: "skip", signature: { kind: "unknown", reason: "failure_element_absent" } }
	return { kind: "refused", reason: "report_element_unsupported", detail: `testcase child ${child.name}` }
}

/**
 * Corroborate the STRUCTURED report against the host-observed TERMINAL fact.
 *
 * This is the bounded Bun family rule. It is deliberately not a general runner law:
 * exit 0 must be backed by a complete all-executed/all-pass observation, exit 1 must be
 * corroborated as a TEST FAILURE (at least one executed failing case, no error case,
 * no unexecuted case), and everything else refuses.
 */
export type BroTerminalCorroboration =
	| { readonly kind: "corroborated"; readonly completion: BroObservationCompletion }
	| { readonly kind: "refused"; readonly reason: BroTerminalRefusalReason; readonly detail: string }

export type BroTerminalRefusalReason =
	| "terminal_observation_unavailable"
	| "terminal_state_not_exited"
	| "terminal_signal_present"
	| "terminal_timeout"
	| "terminal_cancelled"
	| "terminal_exit_code_missing"
	| "terminal_exit_code_unsupported"
	| "terminal_exit_zero_with_failing_cases"
	| "terminal_exit_one_without_test_failure"
	| "terminal_exit_one_with_runner_error"
	| "report_contains_unexecuted_case"

export interface BroObservedTerminalFact {
	readonly jobId: string
	readonly terminalState: string
	readonly exitCode: number | undefined
	readonly signal: string | undefined
	readonly timeout: boolean
	readonly cancelled: boolean
}

export function corroborateBroTerminalObservation(input: {
	readonly terminal: BroObservedTerminalFact | null
	readonly report: BroStructuredReport
}): BroTerminalCorroboration {
	const terminal = input.terminal
	if (terminal === null)
		return { kind: "refused", reason: "terminal_observation_unavailable", detail: "no terminal observation" }
	if (terminal.cancelled) return { kind: "refused", reason: "terminal_cancelled", detail: terminal.terminalState }
	if (terminal.timeout) return { kind: "refused", reason: "terminal_timeout", detail: terminal.terminalState }
	if (terminal.terminalState !== "exited") {
		return { kind: "refused", reason: "terminal_state_not_exited", detail: terminal.terminalState }
	}
	if (terminal.signal !== undefined) {
		return { kind: "refused", reason: "terminal_signal_present", detail: terminal.signal }
	}
	const exitCode = terminal.exitCode
	if (exitCode === undefined || !Number.isInteger(exitCode)) {
		return { kind: "refused", reason: "terminal_exit_code_missing", detail: String(exitCode) }
	}
	const observed = input.report.observed
	if (observed.skip > 0 || observed.error > 0) {
		// A SKIPPED CASE DID NOT EXECUTE and an <error> case is a runner/setup error, not
		// a test failure. Neither can be a member of the required executed universe.
		return {
			kind: "refused",
			reason: observed.error > 0 ? "terminal_exit_one_with_runner_error" : "report_contains_unexecuted_case",
			detail: `skip=${observed.skip} error=${observed.error}`,
		}
	}
	if (exitCode === 0) {
		if (observed.fail > 0) {
			return { kind: "refused", reason: "terminal_exit_zero_with_failing_cases", detail: `fail=${observed.fail}` }
		}
		return { kind: "corroborated", completion: "completed_all_pass" }
	}
	if (exitCode === 1) {
		if (observed.fail === 0) {
			return {
				kind: "refused",
				reason: "terminal_exit_one_without_test_failure",
				detail: "exit 1 without at least one executed failing case is a runner/setup error",
			}
		}
		return { kind: "corroborated", completion: "completed_with_failures" }
	}
	return { kind: "refused", reason: "terminal_exit_code_unsupported", detail: String(exitCode) }
}

/** The normalized, content-addressed observation. */
export interface BroObservationContent {
	readonly schema: typeof BRO_OBSERVATION_SCHEMA
	readonly policyRevision: typeof BRO_OBSERVATION_POLICY_REVISION
	readonly repositoryRoot: string
	readonly subjectCommitOid: string
	readonly subjectTreeOid: string
	readonly subjectContentDigest: string
	readonly checkId: string
	readonly checkFamilyId: string
	readonly checkDefinitionDigest: string
	readonly executableDigest: string
	readonly selection: readonly string[]
	readonly cases: readonly BroCaseObservationRow[]
	readonly counts: { readonly tests: number } & BroCaseCounts
	/** Content identity of THIS normalized observation (not of a commit). */
	readonly observationId: string
}

/**
 * Derive the observation identity from the normalized content.
 *
 * Cases are already in canonical key order, so semantic case ORDER can never change
 * the identity; raw artifact bytes are bound SEPARATELY (a permutation changes the raw
 * digest without changing the identity). The invocation identity, job identity and raw
 * digests are deliberately NOT part of it: the identity names WHAT was observed, the
 * binding names WHICH execution observed it.
 */
export function computeBroObservationId(content: Omit<BroObservationContent, "observationId">): string {
	return sha256Hex(canonicalJson(content))
}

/** The host-owned anchor for one piece of evidence: the digest the HOST computed. */
export interface BroHostAnchor {
	readonly anchorId: string
	readonly kind: "committed-subject-evidence-manifest"
	readonly manifestPath: string
	readonly manifestByteSize: number
	readonly manifestSha256: string
	readonly structuredArtifactPath: string
	readonly structuredArtifactByteSize: number
	readonly structuredArtifactSha256: string
	readonly captureSequence: number
}

/** What the host independently observed about ONE execution. */
export interface BroObservationBinding {
	readonly role: BroObservationRole
	readonly completion: BroObservationCompletion
	readonly observation: BroObservationContent
	readonly invocationId: string
	readonly taskId: string
	readonly jobId: string
	readonly terminal: BroObservedTerminalFact
	readonly anchor: BroHostAnchor
	readonly producerIdentity: string
	readonly manifestPath: string
	readonly assurance: typeof BRO_ASSURANCE_CLASS
	readonly capturedEventSequence: number
}

/** Why an observation was refused at the evidence boundary. */
export type BroObservationRefusalReason =
	| "manifest_missing"
	| "manifest_unparseable"
	| "manifest_shape_invalid"
	| "invocation_mismatch"
	| "task_mismatch"
	| "repository_mismatch"
	| "subject_mismatch"
	| "check_mismatch"
	| "runner_mismatch"
	| "artifact_outside_evidence_destination"
	| "artifact_missing"
	| "artifact_digest_mismatch"
	| "required_artifact_absent"
	| "host_terminal_disagrees_with_manifest"
	| "producer_outcome_unsupported"
	| "producer_outcome_contradicts_terminal"
	| "producer_criteria_inconsistent"
	| "subject_content_not_conserved"
	| "report_extraction_refused"
	| "terminal_corroboration_refused"
	| "evidence_not_host_bound"
	| "observation_identity_mismatch"
	| "assurance_not_admitted"
	| "check_definition_not_established"
	| "candidate_launch_association_required"
	| "evaluation_occurrence_unbound"
	| "evaluation_occurrence_mismatch"

export type BroObservationAdmission =
	| { readonly kind: "admitted_observation"; readonly binding: BroObservationBinding }
	| {
			readonly kind: "refused"
			readonly reason: BroObservationRefusalReason
			readonly detail: string
			/** Distinguishes internally-consistent-but-unbound evidence from invalid evidence. */
			readonly evidenceClass: "invalid_evidence" | "internally_consistent_unbound"
	  }

function refuseObservation(
	reason: BroObservationRefusalReason,
	detail: string,
	evidenceClass: "invalid_evidence" | "internally_consistent_unbound" = "invalid_evidence",
): BroObservationAdmission {
	return { kind: "refused", reason, detail, evidenceClass }
}

/** What the host knows about one execution it is about to admit as evidence. */
export interface BroObservationExpectation {
	readonly role: BroObservationRole
	readonly invocationId: string
	readonly taskId: string
	readonly repositoryRoot: string
	readonly commitOid: string
	readonly treeOid: string
	readonly check: CommittedSubjectCheckDefinition
	readonly terminal: BroObservedTerminalFact
	readonly assurance?: string
}

function findStructuredArtifact(manifest: CommittedSubjectEvidenceManifest): CommittedSubjectEvidenceArtifact | null {
	return manifest.artifacts.find((artifact) => artifact?.kind === "structured_result") ?? null
}

/**
 * VERIFY the retained artifacts against the manifest's own recorded identities.
 *
 * Every artifact must be INSIDE the evidence destination the manifest describes, still
 * present, and still have the recorded byte size and SHA-256. This is the same bounded
 * check the incumbent absolute validator performs; it is re-stated here because the
 * absolute validator refuses non-pass manifests, which are exactly the baseline
 * observations this boundary must admit.
 */
function verifyRetainedArtifacts(
	manifestPath: string,
	manifest: CommittedSubjectEvidenceManifest,
):
	| { readonly artifact: CommittedSubjectEvidenceArtifact }
	| BroRefusal
	| { readonly failed: BroObservationRefusalReason; readonly detail: string } {
	const evidenceRoot = resolve(dirname(manifestPath))
	let structured: CommittedSubjectEvidenceArtifact | null = null
	for (const artifact of manifest.artifacts) {
		if (typeof artifact?.path !== "string" || typeof artifact?.sha256 !== "string") {
			return { failed: "manifest_shape_invalid", detail: "artifact entry" }
		}
		const artifactPath = resolve(artifact.path)
		if (artifactPath !== evidenceRoot && !artifactPath.startsWith(`${evidenceRoot}${sep}`)) {
			return { failed: "artifact_outside_evidence_destination", detail: artifact.path }
		}
		let bytes: Buffer
		try {
			bytes = readFileSync(artifactPath)
		} catch {
			return { failed: "artifact_missing", detail: artifact.path }
		}
		if (bytes.length !== artifact.byteSize) {
			return { failed: "artifact_digest_mismatch", detail: `${artifact.path} size` }
		}
		if (createHash("sha256").update(bytes).digest("hex") !== artifact.sha256) {
			return { failed: "artifact_digest_mismatch", detail: `${artifact.path} sha256` }
		}
		if (artifact.kind === "structured_result") structured = artifact
	}
	if (structured === null) return { failed: "required_artifact_absent", detail: "structured_result" }
	return { artifact: structured }
}

function terminalFactsAgree(left: BroObservedTerminalFact, right: BroObservedTerminalFact): boolean {
	return (
		left.jobId === right.jobId &&
		left.terminalState === right.terminalState &&
		left.exitCode === right.exitCode &&
		left.signal === right.signal &&
		left.timeout === right.timeout &&
		left.cancelled === right.cancelled
	)
}

/**
 * BUILD one validated observation from evidence the HOST has read itself.
 *
 * Every clause is a fact the host can check without believing the workload: the
 * manifest's internal shape, the host-owned check definition identity, the retained
 * artifact digests, the host's OWN terminal observation, subject conservation, the
 * structured report structure and counts, and the terminal corroboration rule.
 *
 * The result is still EVIDENCE: it never issues qualification credit and never
 * converts a completed failure into a pass.
 */
export function buildBroObservation(input: {
	readonly expectation: BroObservationExpectation
	readonly manifestPath: string
	readonly manifestBytes: Buffer
	readonly manifestSha256: string
	readonly structuredArtifactBytes: Buffer
	readonly structuredArtifactSha256: string
	readonly anchorId: string
	readonly captureSequence: number
}): { readonly admission: BroObservationAdmission; readonly anchor: BroHostAnchor | null } {
	const expectation = input.expectation
	let manifest: CommittedSubjectEvidenceManifest
	try {
		const parsed: unknown = JSON.parse(input.manifestBytes.toString("utf8"))
		if (parsed === null || typeof parsed !== "object") {
			return { admission: refuseObservation("manifest_shape_invalid", "not an object"), anchor: null }
		}
		manifest = parsed as CommittedSubjectEvidenceManifest
	} catch (error) {
		return {
			admission: refuseObservation("manifest_unparseable", error instanceof Error ? error.message : String(error)),
			anchor: null,
		}
	}
	const shapeProblem = inspectEvidenceManifestShape(manifest)
	if (shapeProblem !== null) return { admission: refuseObservation("manifest_shape_invalid", shapeProblem), anchor: null }

	// THE HOST'S OWN CHECK DEFINITION. A definition whose digest does not follow from
	// its own content was edited after the host established it.
	if (computeCommittedSubjectCheckDefinitionDigest(expectation.check) !== expectation.check.definitionDigest) {
		return {
			admission: refuseObservation(
				"check_definition_not_established",
				"host check definition digest does not follow from its content",
			),
			anchor: null,
		}
	}
	if (manifest.qualificationInvocationId !== expectation.invocationId) {
		return { admission: refuseObservation("invocation_mismatch", manifest.qualificationInvocationId), anchor: null }
	}
	if (manifest.taskIdentity !== expectation.taskId) {
		return { admission: refuseObservation("task_mismatch", manifest.taskIdentity), anchor: null }
	}
	if (manifest.subjectCommitOid !== expectation.commitOid || manifest.subjectTreeOid !== expectation.treeOid) {
		return {
			admission: refuseObservation("subject_mismatch", `${manifest.subjectCommitOid}/${manifest.subjectTreeOid}`),
			anchor: null,
		}
	}
	if (manifest.checkId !== expectation.check.checkId || manifest.checkDefinitionDigest !== expectation.check.definitionDigest) {
		return { admission: refuseObservation("check_mismatch", manifest.checkId), anchor: null }
	}
	if (manifest.execution.executableDigest !== expectation.check.executableDigest) {
		return { admission: refuseObservation("runner_mismatch", manifest.execution.executableDigest), anchor: null }
	}
	const manifestTerminal: BroObservedTerminalFact = {
		jobId: manifest.execution.jobId,
		terminalState: manifest.execution.terminalState,
		exitCode: manifest.execution.exitCode,
		signal: manifest.execution.terminationSignal,
		timeout: manifest.execution.timeout,
		cancelled: manifest.execution.cancelled,
	}
	if (!terminalFactsAgree(expectation.terminal, manifestTerminal)) {
		return {
			admission: refuseObservation(
				"host_terminal_disagrees_with_manifest",
				`host=${expectation.terminal.terminalState}/${String(expectation.terminal.exitCode)} manifest=${manifestTerminal.terminalState}/${String(manifestTerminal.exitCode)}`,
			),
			anchor: null,
		}
	}
	const integrity = manifest.sourceIntegrity
	if (
		integrity.conserved !== true ||
		integrity.violationCount !== 0 ||
		integrity.preExecutionDigest !== integrity.postExecutionDigest
	) {
		return {
			admission: refuseObservation("subject_content_not_conserved", `${integrity.violationCount} violations`),
			anchor: null,
		}
	}
	const verified = verifyRetainedArtifacts(input.manifestPath, manifest)
	if (!("artifact" in verified)) {
		const failed = verified as { readonly failed: BroObservationRefusalReason; readonly detail: string }
		return { admission: refuseObservation(failed.failed, failed.detail), anchor: null }
	}
	if (verified.artifact.sha256 !== input.structuredArtifactSha256) {
		return {
			admission: refuseObservation(
				"artifact_digest_mismatch",
				"host-captured structured artifact differs from the manifest record",
			),
			anchor: null,
		}
	}

	const reportXml = input.structuredArtifactBytes.toString("utf8")
	const extraction = extractBunJunitObservation({ xml: reportXml, selection: expectation.check.testSelection })
	if (extraction.kind === "refused") {
		return {
			admission: refuseObservation("report_extraction_refused", `${extraction.reason}: ${extraction.detail}`),
			anchor: null,
		}
	}
	const corroboration = corroborateBroTerminalObservation({ terminal: expectation.terminal, report: extraction.report })
	if (corroboration.kind === "refused") {
		return {
			admission: refuseObservation("terminal_corroboration_refused", `${corroboration.reason}: ${corroboration.detail}`),
			anchor: null,
		}
	}
	const expectedOutcome = corroboration.completion === "completed_all_pass" ? "pass" : "fail"
	if (manifest.producerOutcome !== expectedOutcome) {
		return {
			admission: refuseObservation(
				"producer_outcome_contradicts_terminal",
				`producerOutcome=${manifest.producerOutcome} but the corroborated terminal observation is ${corroboration.completion}`,
			),
			anchor: null,
		}
	}
	if (manifest.checkCriteria.satisfied !== (expectedOutcome === "pass")) {
		return {
			admission: refuseObservation(
				"producer_criteria_inconsistent",
				`satisfied=${String(manifest.checkCriteria.satisfied)} outcome=${expectedOutcome}`,
			),
			anchor: null,
		}
	}
	// The manifest's recorded check counts must agree with the report's OWN leaves, so a
	// self-consistent-looking summary cannot stand in for the observed case inventory.
	if (
		manifest.checkCriteria.tests !== extraction.report.declared.tests ||
		manifest.checkCriteria.failures !== extraction.report.observed.fail ||
		manifest.checkCriteria.skipped !== extraction.report.observed.skip
	) {
		return {
			admission: refuseObservation(
				"producer_criteria_inconsistent",
				`manifest counts tests=${manifest.checkCriteria.tests} failures=${manifest.checkCriteria.failures} skipped=${manifest.checkCriteria.skipped} disagree with the report leaves tests=${extraction.report.declared.tests} failures=${extraction.report.observed.fail} skipped=${extraction.report.observed.skip}`,
			),
			anchor: null,
		}
	}
	const contentWithoutId: Omit<BroObservationContent, "observationId"> = {
		schema: BRO_OBSERVATION_SCHEMA,
		policyRevision: BRO_OBSERVATION_POLICY_REVISION,
		repositoryRoot: resolve(manifest.repositoryIdentity.repositoryRoot),
		subjectCommitOid: manifest.subjectCommitOid,
		subjectTreeOid: manifest.subjectTreeOid,
		subjectContentDigest: manifest.subjectContentDigest,
		checkId: manifest.checkId,
		checkFamilyId: manifest.checkFamilyId,
		checkDefinitionDigest: manifest.checkDefinitionDigest,
		executableDigest: manifest.execution.executableDigest,
		selection: [...expectation.check.testSelection].map((entry) => entry.replace(/^\.\//, "")).sort(),
		cases: extraction.report.cases,
		counts: {
			tests: extraction.report.cases.length,
			pass: extraction.report.observed.pass,
			fail: extraction.report.observed.fail,
			skip: extraction.report.observed.skip,
			error: extraction.report.observed.error,
		},
	}
	const observation: BroObservationContent = {
		...contentWithoutId,
		observationId: computeBroObservationId(contentWithoutId),
	}
	const anchor: BroHostAnchor = {
		anchorId: input.anchorId,
		kind: "committed-subject-evidence-manifest",
		manifestPath: resolve(input.manifestPath),
		manifestByteSize: input.manifestBytes.length,
		manifestSha256: input.manifestSha256,
		structuredArtifactPath: resolve(verified.artifact.path),
		structuredArtifactByteSize: input.structuredArtifactBytes.length,
		structuredArtifactSha256: input.structuredArtifactSha256,
		captureSequence: input.captureSequence,
	}
	return {
		anchor,
		admission: {
			kind: "admitted_observation",
			binding: {
				role: expectation.role,
				completion: corroboration.completion,
				observation,
				invocationId: manifest.qualificationInvocationId,
				taskId: manifest.taskIdentity,
				jobId: manifest.execution.jobId,
				terminal: expectation.terminal,
				anchor,
				producerIdentity: manifest.producerIdentity,
				manifestPath: resolve(input.manifestPath),
				assurance: BRO_ASSURANCE_CLASS,
				capturedEventSequence: input.captureSequence,
			},
		},
	}
}

/** Per-case failure-signature comparison. Never forced when a signature is unknown. */
export type BroFailureEquivalence = "known_equal" | "known_different" | "unknown" | "not_applicable"

/** One case of an admitted pair, as EVIDENCE INPUT for the comparison relation. */
export interface BroPairedCaseEvidence {
	readonly key: string
	readonly identity: BroCaseIdentity
	/** `absent` marks a case the baseline never observed (authorized additive extension only). */
	readonly baselineOutcome: "pass" | "fail" | "absent"
	readonly baselineFailure: BroFailureSignature | null
	readonly candidateOutcome: "pass" | "fail"
	readonly candidateFailure: BroFailureSignature | null
	readonly failureEquivalence: BroFailureEquivalence
}

/**
 * ACT-CLINEMM-VE-BRQ-04-C3-C1 — THE COMPLETE OBLIGATION ASSOCIATION.
 *
 * The exact task/session/item/condition/request association that a comparison is
 * authorized FOR. It is bound to the comparison authorization BEFORE the candidate
 * evaluation is authorized/run, so the frozen decision's `ObligationBinding` is
 * derived from a STORED authorized relation rather than filled from the destination
 * ledger at settlement time.
 */
export interface BroObligationBindingRef {
	readonly taskId: string
	readonly sessionId: string
	readonly itemId: string
	readonly conditionId: string
	readonly requestRevision: number
}

/** Usable non-empty text, bounded and trimmed. */
function usableBindingText(value: unknown): string | null {
	if (typeof value !== "string") return null
	if (value.length === 0 || value.length > 400) return null
	if (value !== value.trim()) return null
	return value
}

/**
 * Normalize a complete obligation association, or `null` when ANY member is
 * unusable or absent. A comparison authorization requires ALL FIVE members, so
 * an incomplete association can never be stored as authority.
 */
export function usableObligationBinding(value: unknown): BroObligationBindingRef | null {
	if (value === null || typeof value !== "object") return null
	const raw = value as Partial<Record<keyof BroObligationBindingRef, unknown>>
	const taskId = usableBindingText(raw.taskId)
	const sessionId = usableBindingText(raw.sessionId)
	const itemId = usableBindingText(raw.itemId)
	const conditionId = usableBindingText(raw.conditionId)
	const requestRevision = raw.requestRevision
	if (taskId === null || sessionId === null || itemId === null || conditionId === null) return null
	if (typeof requestRevision !== "number" || !Number.isInteger(requestRevision) || requestRevision < 1) return null
	return Object.freeze({ taskId, sessionId, itemId, conditionId, requestRevision })
}

/** Two obligation associations name exactly the same relation. */
export function sameObligationBinding(left: BroObligationBindingRef, right: BroObligationBindingRef): boolean {
	return (
		left.taskId === right.taskId &&
		left.sessionId === right.sessionId &&
		left.itemId === right.itemId &&
		left.conditionId === right.conditionId &&
		left.requestRevision === right.requestRevision
	)
}

/**
 * The typed paired-evidence handoff.
 *
 * It carries EXACTLY the facts the corrected formal model's input relation needs, so no
 * part of the baseline/required-inventory/authorization/observation binding is a
 * model-supplied guess. It is NOT a verdict: no classification and no credit.
 */
export interface BroPairedEvidenceHandoff {
	readonly kind: "admitted_pair_evidence"
	readonly schema: typeof BRO_OBSERVATION_SCHEMA
	readonly policyRevision: typeof BRO_OBSERVATION_POLICY_REVISION
	readonly epoch: number
	readonly authorizationRevision: number
	readonly evaluationId: string
	readonly baselineObservationId: string
	readonly candidateObservationId: string
	/**
	 * ACT-CLINEMM-VE-BRQ-04-C3-C1: the obligation association the comparison was
	 * authorized for, copied from the STORED authorization record (never supplied
	 * by the settlement caller and never filled from the destination ledger).
	 */
	readonly obligation: BroObligationBindingRef
	readonly baseline: BroObservationBinding
	readonly candidate: BroObservationBinding
	readonly requiredInventory: readonly string[]
	readonly inventoryPolicy: "closed" | "authorized_additive"
	readonly admittedCaseKeys: readonly string[]
	readonly cases: readonly BroPairedCaseEvidence[]
	readonly stability: "single_observation_not_nondeterminism_proof" | "consistent_repeat"
	readonly admissionEventSequence: number
	readonly assurance: typeof BRO_ASSURANCE_CLASS
	readonly authorityClass: "in_process_host_authority_v1"
	readonly absoluteCredit: "not_issued"
	readonly settlement: "not_performed"
	readonly limits: {
		readonly reportProvenance: "NOT_ESTABLISHED"
		readonly osIsolation: "NOT_ESTABLISHED"
		readonly continuousIntegrity: "NOT_ESTABLISHED"
		readonly durableCrossRestartIntegrity: "NOT_ESTABLISHED"
	}
}

/** Why a baseline was not established. */
export type BroBaselineRefusalReason =
	| "observation_not_admitted"
	| "observation_role_not_baseline"
	| "observation_not_host_bound"
	| "observation_identity_mismatch"
	| "baseline_inventory_empty"
	| "baseline_observations_inconsistent"
	| "baseline_observations_not_distinct"
	| "assurance_not_admitted"

export type BroBaselineEstablishment =
	| {
			readonly kind: "established"
			readonly epoch: number
			readonly baselineObservationId: string
			readonly requiredInventory: readonly string[]
			readonly stability: "single_observation_not_nondeterminism_proof" | "consistent_repeat"
			readonly establishedEventSequence: number
			readonly observationCount: number
	  }
	| { readonly kind: "refused"; readonly reason: BroBaselineRefusalReason; readonly detail: string }

/** Why a comparison was not authorized. */
export type BroComparisonAuthorizationRefusalReason =
	| "baseline_not_established"
	| "candidate_invocation_unusable"
	| "candidate_invocation_not_distinct"
	| "candidate_source_unusable"
	| "assurance_not_admitted"
	| "scope_unsupported"

export type BroComparisonAuthorization =
	| {
			readonly kind: "authorized"
			readonly epoch: number
			readonly revision: number
			readonly evaluationId: string
			readonly baselineObservationId: string
			readonly requiredInventory: readonly string[]
			readonly candidateCommitOid: string
			readonly candidateTreeOid: string
			readonly candidateInvocationId: string
			readonly admitsNewCases: boolean
			readonly sameSourceAsBaseline: boolean
			/** ACT-CLINEMM-VE-BRQ-04-C3-C1: the bound obligation association. */
			readonly obligation: BroObligationBindingRef
			readonly authorizedEventSequence: number
	  }
	| { readonly kind: "refused"; readonly reason: BroComparisonAuthorizationRefusalReason; readonly detail: string }

/** Why a pair was not admitted. */
export type BroPairAdmissionRefusalReason =
	| "baseline_not_established"
	| "authorization_unknown"
	| "authorization_superseded"
	| "authorization_epoch_stale"
	| "authorization_scope_mismatch"
	| "observation_not_admitted"
	| "observation_role_mismatch"
	| "observation_not_host_bound"
	| "observation_identity_mismatch"
	| "baseline_observation_mismatch"
	| "candidate_source_mismatch"
	| "candidate_invocation_mismatch"
	| "candidate_reuses_baseline_invocation"
	| "incompatible_repository"
	| "incompatible_check_or_runner"
	| "incompatible_selection"
	| "incompatible_policy"
	| "required_case_missing"
	| "unauthorized_additional_case"
	| "candidate_not_completed_evidence"
	| "assurance_not_admitted"
	| "evaluation_occurrence_unbound"
	| "evaluation_occurrence_mismatch"

export type BroPairedAdmission =
	| { readonly kind: "admitted"; readonly handoff: BroPairedEvidenceHandoff }
	| {
			readonly kind: "refused"
			readonly reason: BroPairAdmissionRefusalReason
			readonly detail: string
			readonly evidenceClass: "invalid_evidence" | "stale_or_foreign_authority"
	  }

function refusePair(
	reason: BroPairAdmissionRefusalReason,
	detail: string,
	evidenceClass: "invalid_evidence" | "stale_or_foreign_authority" = "invalid_evidence",
): BroPairedAdmission {
	return { kind: "refused", reason, detail, evidenceClass }
}

interface BroBaselineRecord {
	readonly epoch: number
	readonly observationId: string
	readonly requiredInventory: readonly string[]
	readonly repositoryRoot: string
	readonly source: { readonly commitOid: string; readonly treeOid: string }
	readonly checkId: string
	readonly checkFamilyId: string
	readonly checkDefinitionDigest: string
	readonly executableDigest: string
	readonly selection: readonly string[]
	readonly policyRevision: string
	readonly stability: "single_observation_not_nondeterminism_proof" | "consistent_repeat"
	readonly invocationIds: readonly string[]
	readonly jobIds: readonly string[]
	/** The exact host-recorded canonical anchor ids accepted as THIS baseline. */
	readonly acceptedAnchorIds: readonly string[]
	readonly establishedEventSequence: number
}

interface BroAuthorizationRecord {
	readonly revision: number
	readonly epoch: number
	readonly evaluationId: string
	readonly baselineObservationId: string
	readonly candidateCommitOid: string
	readonly candidateTreeOid: string
	readonly candidateInvocationId: string
	readonly admitsNewCases: boolean
	readonly requiredAssurance: string
	/** ACT-CLINEMM-VE-BRQ-04-C3-C1: the obligation association bound BEFORE the evaluation. */
	readonly obligation: BroObligationBindingRef
	readonly authorizedEventSequence: number
}

/**
 * ACT-CLINEMM-VE-BRQ-04-C3-C1 — one side's AUTHORITY-OWNED bounded repeat evidence.
 * Derived from owned canonical records only, never from caller-supplied arrays.
 */
export interface BroOwnedSideRepeatEvidence {
	readonly observationIds: readonly string[]
	readonly invocationIds: readonly string[]
	readonly jobIds: readonly string[]
}

/**
 * ACT-CLINEMM-VE-BRQ-04-C3-C1 — the complete owned settlement evidence the
 * authority resolves for the CURRENT admitted pair. This is the ONLY input the
 * settlement mapping boundary may consume.
 */
export interface BroOwnedSettlementEvidence {
	readonly handoff: BroPairedEvidenceHandoff
	readonly baselineRepeat: BroOwnedSideRepeatEvidence
	readonly candidateRepeat: BroOwnedSideRepeatEvidence
	readonly obligation: BroObligationBindingRef
	/** Observed environment identity shared by both sides (owned observed facts). */
	readonly environmentIdentity: string
	readonly assurance: typeof BRO_ASSURANCE_CLASS
	/** Both sides' retained manifest + artifact bytes were re-verified at resolution. */
	readonly retainedEvidenceReverified: boolean
}

export type BroSettlementEvidenceRefusalReason =
	| "baseline_not_established"
	| "authorization_unknown"
	| "authorization_superseded"
	| "authorization_epoch_stale"
	| "assurance_not_admitted"
	| "obligation_binding_mismatch"
	| "pair_not_admitted"
	| "observation_not_host_bound"
	| "observation_identity_mismatch"

export type BroSettlementEvidenceResolution =
	| { readonly kind: "resolved"; readonly evidence: BroOwnedSettlementEvidence }
	| { readonly kind: "refused"; readonly reason: BroSettlementEvidenceRefusalReason; readonly detail: string }

/** A read-only view of the authority's current trusted state. */
export interface BroAuthoritySnapshot {
	readonly epoch: number
	readonly baselineObservationId: string | null
	readonly requiredInventory: readonly string[]
	readonly currentAuthorizationRevision: number | null
	readonly currentEvaluationId: string | null
	readonly supersededEvaluationIds: readonly string[]
	readonly eventSequence: number
	readonly anchorCount: number
	readonly admittedPairEventSequences: readonly number[]
}

/** The host-owned canonical record of ONE admitted observation binding at capture. */
interface BroCanonicalObservationRecord {
	readonly anchorId: string
	readonly binding: BroObservationBinding
	readonly anchor: BroHostAnchor
}

/**
 * The host-owned EVALUATION OCCURRENCE record for one authorized candidate launch.
 *
 * A candidate observation may only be admitted when this record ties the CURRENT
 * authorization/evaluation to the actual invocation and job that the host launched and
 * observed, and the captured observation to that occurrence's retained evidence.
 */
interface BroOccurrenceRecord {
	readonly evaluationId: string
	readonly authorizationRevision: number
	readonly epoch: number
	readonly candidateCommitOid: string
	readonly candidateTreeOid: string
	readonly invocationId: string
	readonly taskId: string
	readonly authorizationEventSequence: number
	readonly launchEventSequence: number
	jobId: string | null
	manifestPath: string | null
	anchorId: string | null
	observationId: string | null
	terminal: BroObservedTerminalFact | null
	capturedEventSequence: number | null
	status: "launching" | "captured" | "refused"
}

/** The occurrence context a candidate capture is bound to at the launch boundary. */
interface BroOccurrenceCaptureContext {
	readonly evaluationId: string
	readonly authorizationRevision: number
	readonly epoch: number
	readonly jobId: string
	readonly invocationId: string
	readonly launchEventSequence: number
}

/** The host-observed launch/capture facts of one authorized candidate occurrence. */
export interface BroCandidateLaunchObservation {
	readonly evaluationId: string
	readonly authorizationRevision: number
	readonly epoch: number
	readonly invocationId: string
	readonly jobId: string
	readonly launchEventSequence: number
	readonly capturedEventSequence: number
	readonly manifestPath: string
	readonly anchorId: string
	readonly observationId: string
	readonly terminal: BroObservedTerminalFact
}

/** Why an authorized candidate launch was refused. */
export type BroCandidateLaunchRefusalReason =
	| "baseline_not_established"
	| "authorization_unknown"
	| "authorization_superseded"
	| "authorization_epoch_stale"
	| "assurance_not_admitted"
	/** ACT-CLINEMM-VE-BRQ-04-C3-C1: the authorization carries no complete obligation association. */
	| "scope_unsupported"
	| "check_definition_not_established"
	| "incompatible_check_or_runner"
	| "incompatible_selection"
	| "incompatible_repository"
	| "candidate_occurrence_already_used"
	| "producer_invocation_failed"
	| "producer_execution_unavailable"
	| "candidate_invocation_mismatch"
	| "candidate_source_mismatch"
	| "candidate_job_unobserved"
	| "evidence_manifest_absent"
	| BroObservationRefusalReason

export type BroCandidateLaunchResult =
	| {
			readonly kind: "captured"
			readonly binding: BroObservationBinding
			readonly launch: BroCandidateLaunchObservation
			readonly result: CommittedSubjectQualificationResult
	  }
	| {
			readonly kind: "refused"
			readonly stage: "authorization" | "launch" | "capture"
			readonly reason: BroCandidateLaunchRefusalReason
			readonly detail: string
			readonly result: CommittedSubjectQualificationResult | null
	  }

/** A read-only view of the authority's current trusted state. */
/**
 * THE HOST-OWNED PAIRED-EVIDENCE AUTHORITY.
 *
 * A CAPPED IN-PROCESS CAPABILITY. The host creates it and keeps the reference; a
 * workload has no handle to it, no method takes a workload-supplied assertion as
 * authority, and nothing in it is a verdict or a grant of credit. Its whole job is to
 * keep ONE ordered baseline/comparison lifecycle honest and to admit a pair as evidence.
 *
 * LIMITS (recorded on every handoff): in-process and run-scoped. A restart loses the
 * registry, and trust is lost with it; durability, persistence and effect-time
 * linearization are NOT established. BRQ-04 must revalidate current state at settlement.
 */
export class BroPairedEvidenceAuthority {
	private readonly assurance: string
	/** The host-owned canonical binding records, keyed by anchor id. */
	private readonly canonicalRecords = new Map<string, BroCanonicalObservationRecord>()
	/** The host-owned evaluation occurrences, keyed by evaluation id (one launch each). */
	private readonly occurrences = new Map<string, BroOccurrenceRecord>()
	/**
	 * ACT-CLINEMM-VE-BRQ-04-C3-C1 — the host-owned record of the admitted pair per
	 * evaluation. Settlement resolves its evidence from THIS record, never from a
	 * caller-supplied handoff object.
	 */
	private readonly admittedPairs = new Map<string, BroPairedEvidenceHandoff>()
	private readonly supersededEvaluationIds = new Set<string>()
	private readonly admittedPairEventSequences: number[] = []
	private epochs = 0
	private eventSequence = 0
	private anchorSequence = 0
	private baseline: BroBaselineRecord | null = null
	private authorization: BroAuthorizationRecord | null = null
	private authorizationRevisions = 0

	constructor(options: { readonly assurance?: string } = {}) {
		this.assurance = options.assurance ?? BRO_ASSURANCE_CLASS
	}

	/** The ordered event counter. Correlation order, never wall-clock or git chronology. */
	private nextEventSequence(): number {
		this.eventSequence += 1
		return this.eventSequence
	}

	snapshot(): BroAuthoritySnapshot {
		return {
			epoch: this.epochs,
			baselineObservationId: this.baseline?.observationId ?? null,
			requiredInventory: [...(this.baseline?.requiredInventory ?? [])],
			currentAuthorizationRevision: this.authorization?.revision ?? null,
			currentEvaluationId: this.authorization?.evaluationId ?? null,
			supersededEvaluationIds: [...this.supersededEvaluationIds],
			eventSequence: this.eventSequence,
			anchorCount: this.canonicalRecords.size,
			admittedPairEventSequences: [...this.admittedPairEventSequences],
		}
	}

	/**
	 * CAPTURE one BASELINE observation from evidence the host reads itself.
	 *
	 * A candidate (`subject`) observation may only be produced by
	 * `launchAuthorizedCandidate`, which binds it to the current authorized evaluation
	 * occurrence and the actual launched job. A bare capture of role `subject` is
	 * refused: a self-consistent caller record is never an authoritative observation.
	 */
	captureObservation(input: {
		readonly expectation: BroObservationExpectation
		readonly manifestPath: string
	}): BroObservationAdmission {
		if (input.expectation.role === "subject") {
			return refuseObservation(
				"candidate_launch_association_required",
				"a subject observation requires an authorized candidate launch occurrence",
			)
		}
		return this.captureObservationInternal(input, null)
	}

	private captureObservationInternal(
		input: {
			readonly expectation: BroObservationExpectation
			readonly manifestPath: string
		},
		occurrenceContext: BroOccurrenceCaptureContext | null,
	): BroObservationAdmission {
		const expectation = input.expectation
		if (expectation.role === "subject") {
			if (occurrenceContext === null) {
				return refuseObservation(
					"candidate_launch_association_required",
					"a subject observation requires an authorized candidate launch occurrence",
				)
			}
			const baseline = this.baseline
			const authorization = this.authorization
			if (
				baseline === null ||
				authorization === null ||
				authorization.revision !== occurrenceContext.authorizationRevision ||
				authorization.evaluationId !== occurrenceContext.evaluationId ||
				authorization.epoch !== occurrenceContext.epoch ||
				baseline.epoch !== occurrenceContext.epoch
			) {
				return refuseObservation(
					"evaluation_occurrence_mismatch",
					`capture authorization no longer matches evaluation ${occurrenceContext.evaluationId}`,
				)
			}
			const occurrence = this.occurrences.get(occurrenceContext.evaluationId)
			if (
				occurrence === undefined ||
				occurrence.authorizationRevision !== occurrenceContext.authorizationRevision ||
				occurrence.epoch !== occurrenceContext.epoch ||
				occurrence.invocationId !== occurrenceContext.invocationId ||
				occurrence.jobId !== occurrenceContext.jobId ||
				occurrence.launchEventSequence !== occurrenceContext.launchEventSequence ||
				expectation.invocationId !== occurrenceContext.invocationId ||
				expectation.terminal.jobId !== occurrenceContext.jobId
			) {
				return refuseObservation(
					"evaluation_occurrence_unbound",
					`no owned launch occurrence matches ${occurrenceContext.evaluationId}`,
				)
			}
		}
		let manifestBytes: Buffer
		try {
			manifestBytes = readFileSync(input.manifestPath)
		} catch (error) {
			return refuseObservation("manifest_missing", error instanceof Error ? error.message : String(error))
		}
		const manifestSha256 = createHash("sha256").update(manifestBytes).digest("hex")
		let manifest: CommittedSubjectEvidenceManifest
		try {
			const parsed: unknown = JSON.parse(manifestBytes.toString("utf8"))
			if (parsed === null || typeof parsed !== "object") {
				return refuseObservation("manifest_shape_invalid", "not an object")
			}
			manifest = parsed as CommittedSubjectEvidenceManifest
		} catch (error) {
			return refuseObservation("manifest_unparseable", error instanceof Error ? error.message : String(error))
		}
		const structured = findStructuredArtifact(manifest)
		if (structured === null) return refuseObservation("required_artifact_absent", "structured_result")
		let structuredBytes: Buffer
		try {
			structuredBytes = readFileSync(structured.path)
		} catch (error) {
			return refuseObservation("artifact_missing", error instanceof Error ? error.message : String(error))
		}
		const structuredSha256 = createHash("sha256").update(structuredBytes).digest("hex")
		if (expectation.assurance !== undefined && expectation.assurance !== this.assurance) {
			return refuseObservation("assurance_not_admitted", expectation.assurance, "internally_consistent_unbound")
		}
		this.anchorSequence += 1
		const captureSequence = this.nextEventSequence()
		const anchorId = `bro-anchor-${this.anchorSequence}-${manifestSha256.slice(0, 16)}`
		const built = buildBroObservation({
			expectation,
			manifestPath: input.manifestPath,
			manifestBytes,
			manifestSha256,
			structuredArtifactBytes: structuredBytes,
			structuredArtifactSha256: structuredSha256,
			anchorId,
			captureSequence,
		})
		if (built.anchor === null) return built.admission
		if (built.admission.kind !== "admitted_observation") return built.admission
		const canonicalBinding = deepFreeze(
			deepClone({ ...built.admission.binding, capturedEventSequence: built.anchor.captureSequence }),
		)
		const canonicalAnchor = deepFreeze(deepClone(built.anchor))
		this.canonicalRecords.set(canonicalAnchor.anchorId, {
			anchorId: canonicalAnchor.anchorId,
			binding: canonicalBinding,
			anchor: canonicalAnchor,
		})
		return { kind: "admitted_observation", binding: canonicalBinding }
	}

	/**
	 * RESOLVE the host-owned canonical record for a supplied binding and revalidate the
	 * live retained evidence against the anchor recorded at capture.
	 *
	 * A supplied binding must be IDENTICAL to the canonical binding the host recorded at
	 * capture (not merely self-consistent), and the retained manifest AND structured
	 * artifact bytes must still match the anchor. Missing, changed or invalid evidence
	 * fails closed.
	 */
	private resolveCanonicalRecord(
		binding: BroObservationBinding,
	): { readonly record: BroCanonicalObservationRecord } | { readonly refusal: BroPairAdmissionRefusalReason } {
		const anchorId = (binding as { anchor?: { anchorId?: unknown } } | null)?.anchor?.anchorId
		if (typeof anchorId !== "string" || anchorId.length === 0) {
			return { refusal: "observation_not_host_bound" }
		}
		const record = this.canonicalRecords.get(anchorId)
		if (record === undefined) return { refusal: "observation_not_host_bound" }
		if (stableCanonical(binding) !== stableCanonical(record.binding)) {
			const observation = (binding as { observation?: BroObservationContent } | null)?.observation
			if (observation !== undefined && observation !== null && typeof observation === "object") {
				const { observationId, ...rest } = observation
				let follows = false
				try {
					follows =
						typeof observationId === "string" &&
						computeBroObservationId(rest as Omit<BroObservationContent, "observationId">) === observationId
				} catch {
					follows = false
				}
				if (!follows) return { refusal: "observation_identity_mismatch" }
			}
			return { refusal: "observation_not_host_bound" }
		}
		const anchor = record.anchor
		let manifestBytes: Buffer
		try {
			manifestBytes = readFileSync(anchor.manifestPath)
		} catch {
			return { refusal: "observation_not_host_bound" }
		}
		if (manifestBytes.length !== anchor.manifestByteSize) return { refusal: "observation_not_host_bound" }
		if (createHash("sha256").update(manifestBytes).digest("hex") !== anchor.manifestSha256) {
			return { refusal: "observation_not_host_bound" }
		}
		let manifest: CommittedSubjectEvidenceManifest
		try {
			const parsed: unknown = JSON.parse(manifestBytes.toString("utf8"))
			if (parsed === null || typeof parsed !== "object") return { refusal: "observation_not_host_bound" }
			manifest = parsed as CommittedSubjectEvidenceManifest
		} catch {
			return { refusal: "observation_not_host_bound" }
		}
		if (inspectEvidenceManifestShape(manifest) !== null) return { refusal: "observation_not_host_bound" }
		const verified = verifyRetainedArtifacts(anchor.manifestPath, manifest)
		if (!("artifact" in verified)) return { refusal: "observation_not_host_bound" }
		const artifact = verified.artifact
		if (
			resolve(artifact.path) !== anchor.structuredArtifactPath ||
			artifact.sha256 !== anchor.structuredArtifactSha256 ||
			artifact.byteSize !== anchor.structuredArtifactByteSize
		) {
			return { refusal: "observation_not_host_bound" }
		}
		let artifactBytes: Buffer
		try {
			artifactBytes = readFileSync(anchor.structuredArtifactPath)
		} catch {
			return { refusal: "observation_not_host_bound" }
		}
		if (artifactBytes.length !== anchor.structuredArtifactByteSize) return { refusal: "observation_not_host_bound" }
		if (createHash("sha256").update(artifactBytes).digest("hex") !== anchor.structuredArtifactSha256) {
			return { refusal: "observation_not_host_bound" }
		}
		return { record }
	}

	/**
	 * ESTABLISH a baseline epoch from host-selected observation(s).
	 *
	 * The baseline's required inventory is the COMPLETE case universe of the immutable
	 * baseline observation — never a caller-supplied subset. Repeats are permitted and
	 * must agree exactly (identical observation identity, distinct runs). Either way the
	 * result is an explicit, monotonic epoch, and any previously current comparison is
	 * cleared (its evaluation identity becomes superseded).
	 */
	establishBaseline(input: { readonly observations: readonly BroObservationBinding[] }): BroBaselineEstablishment {
		return this.establishBaselineEpoch(input.observations)
	}

	/** REPLACE the baseline: an explicit, authorized, fresh monotonic epoch. */
	replaceBaseline(input: { readonly observations: readonly BroObservationBinding[] }): BroBaselineEstablishment {
		return this.establishBaselineEpoch(input.observations)
	}

	private establishBaselineEpoch(observations: readonly BroObservationBinding[]): BroBaselineEstablishment {
		const refuse = (reason: BroBaselineRefusalReason, detail: string): BroBaselineEstablishment => ({
			kind: "refused",
			reason,
			detail,
		})
		if (observations.length === 0) return refuse("observation_not_admitted", "no observation supplied")
		const canonical: BroObservationBinding[] = []
		for (const binding of observations) {
			if (binding.assurance !== this.assurance) return refuse("assurance_not_admitted", String(binding.assurance))
			if (binding.role !== "baseline") return refuse("observation_role_not_baseline", binding.role)
			const resolved = this.resolveCanonicalRecord(binding)
			if ("refusal" in resolved) {
				const reason =
					resolved.refusal === "observation_identity_mismatch"
						? "observation_identity_mismatch"
						: "observation_not_host_bound"
				return refuse(reason as BroBaselineRefusalReason, binding.invocationId)
			}
			if (resolved.record.binding.observation.cases.length === 0) {
				return refuse("baseline_inventory_empty", binding.invocationId)
			}
			canonical.push(resolved.record.binding)
		}
		const first = canonical[0]
		for (const other of canonical.slice(1)) {
			if (other.observation.observationId !== first.observation.observationId) {
				return refuse(
					"baseline_observations_inconsistent",
					`${first.invocationId} observed ${first.observation.observationId} but ${other.invocationId} observed ${other.observation.observationId}`,
				)
			}
		}
		if (canonical.length > 1) {
			const invocations = new Set(canonical.map((binding) => binding.invocationId))
			const jobs = new Set(canonical.map((binding) => binding.jobId))
			if (invocations.size !== canonical.length || jobs.size !== canonical.length) {
				return refuse("baseline_observations_not_distinct", "a repeat must be a distinct invocation and job")
			}
		}
		const observation = first.observation
		this.epochs += 1
		if (this.authorization !== null) this.supersededEvaluationIds.add(this.authorization.evaluationId)
		this.authorization = null
		const requiredInventory = Object.freeze([...new Set(observation.cases.map((row) => row.key))].sort())
		const sequence = this.nextEventSequence()
		this.baseline = {
			epoch: this.epochs,
			observationId: observation.observationId,
			requiredInventory,
			repositoryRoot: observation.repositoryRoot,
			source: { commitOid: observation.subjectCommitOid, treeOid: observation.subjectTreeOid },
			checkId: observation.checkId,
			checkFamilyId: observation.checkFamilyId,
			checkDefinitionDigest: observation.checkDefinitionDigest,
			executableDigest: observation.executableDigest,
			selection: Object.freeze([...observation.selection]),
			policyRevision: observation.policyRevision,
			stability: canonical.length > 1 ? "consistent_repeat" : "single_observation_not_nondeterminism_proof",
			invocationIds: Object.freeze(canonical.map((binding) => binding.invocationId)),
			jobIds: Object.freeze(canonical.map((binding) => binding.jobId)),
			acceptedAnchorIds: Object.freeze(canonical.map((binding) => binding.anchor.anchorId)),
			establishedEventSequence: sequence,
		}
		return {
			kind: "established",
			epoch: this.baseline.epoch,
			baselineObservationId: this.baseline.observationId,
			requiredInventory: [...requiredInventory],
			stability: this.baseline.stability,
			establishedEventSequence: sequence,
			observationCount: canonical.length,
		}
	}

	/**
	 * AUTHORIZE one specific comparison for the CURRENT admitted baseline.
	 *
	 * It binds: the current epoch and immutable baseline observation identity, the
	 * complete required inventory, the expected candidate committed source, a SEPARATE
	 * candidate invocation identity (the caller must name it BEFORE the candidate runs),
	 * the inventory policy and the required assurance.
	 *
	 * Every call mints a FRESH evaluation occurrence and supersedes the previous one: an
	 * older authorization (or an observation captured under it) can never become current
	 * merely because a newer authorization carries the same epoch.
	 */
	authorizeComparison(input: {
		readonly candidateCommitOid: string
		readonly candidateTreeOid: string
		readonly candidateInvocationId: string
		readonly admitsNewCases?: boolean
		readonly requiredAssurance?: string
		/**
		 * ACT-CLINEMM-VE-BRQ-04-C3-C1 — THE OBLIGATION ASSOCIATION BOUND BEFORE
		 * THE EVALUATION. The complete task/session/item/condition/request
		 * association the comparison is authorized FOR is supplied to the
		 * authority BEFORE the candidate evaluation can be launched, and stored in
		 * the authorization record. Its absence or malformation refuses: a
		 * comparison is never authorized without an owning obligation.
		 */
		readonly obligation: BroObligationBindingRef
	}): BroComparisonAuthorization {
		const refuse = (reason: BroComparisonAuthorizationRefusalReason, detail: string): BroComparisonAuthorization => ({
			kind: "refused",
			reason,
			detail,
		})
		const baseline = this.baseline
		if (baseline === null) return refuse("baseline_not_established", "no baseline epoch")
		const requiredAssurance = input.requiredAssurance ?? BRO_ASSURANCE_CLASS
		if (requiredAssurance !== this.assurance) return refuse("assurance_not_admitted", requiredAssurance)
		const obligation = usableObligationBinding(input.obligation)
		if (obligation === null) {
			return refuse("scope_unsupported", "the comparison requires a complete obligation association")
		}
		const invocation = input.candidateInvocationId
		if (
			typeof invocation !== "string" ||
			invocation.length === 0 ||
			invocation.length > 200 ||
			invocation !== invocation.trim()
		) {
			return refuse("candidate_invocation_unusable", String(invocation))
		}
		if (!/^[A-Za-z0-9._:-]+$/.test(invocation)) return refuse("candidate_invocation_unusable", invocation)
		if (baseline.invocationIds.includes(invocation)) {
			return refuse("candidate_invocation_not_distinct", invocation)
		}
		if (!/^[0-9a-f]{40}$/.test(input.candidateCommitOid) || !/^[0-9a-f]{40}$/.test(input.candidateTreeOid)) {
			return refuse("candidate_source_unusable", `${input.candidateCommitOid}/${input.candidateTreeOid}`)
		}
		this.authorizationRevisions += 1
		const revision = this.authorizationRevisions
		if (this.authorization !== null) this.supersededEvaluationIds.add(this.authorization.evaluationId)
		const sequence = this.nextEventSequence()
		const evaluationId = `bro-eval-${revision}-${sha256Hex(`${baseline.observationId}:${input.candidateCommitOid}:${invocation}:${revision}`).slice(0, 16)}`
		this.authorization = {
			revision,
			epoch: baseline.epoch,
			evaluationId,
			baselineObservationId: baseline.observationId,
			candidateCommitOid: input.candidateCommitOid,
			candidateTreeOid: input.candidateTreeOid,
			candidateInvocationId: invocation,
			admitsNewCases: input.admitsNewCases === true,
			requiredAssurance,
			obligation,
			authorizedEventSequence: sequence,
		}
		return {
			kind: "authorized",
			epoch: baseline.epoch,
			revision,
			evaluationId,
			baselineObservationId: baseline.observationId,
			requiredInventory: [...baseline.requiredInventory],
			candidateCommitOid: input.candidateCommitOid,
			candidateTreeOid: input.candidateTreeOid,
			candidateInvocationId: invocation,
			admitsNewCases: this.authorization.admitsNewCases,
			sameSourceAsBaseline:
				baseline.source.commitOid === input.candidateCommitOid && baseline.source.treeOid === input.candidateTreeOid,
			obligation,
			authorizedEventSequence: sequence,
		}
	}

	/**
	 * AUTHORIZE-BOUND CANDIDATE LAUNCH (host-only orchestration adapter).
	 *
	 * Starts the incumbent committed-subject producer for the CURRENT authorization's
	 * exact candidate source, invocation and approved check, records the host-observed
	 * launch occurrence and job at the actual launch boundary, and binds the produced
	 * observation to that occurrence. A candidate observation is never produced without
	 * this occurrence; a new authorization always requires a FRESH occurrence even for
	 * the same candidate source.
	 */
	async launchAuthorizedCandidate(input: {
		readonly authorizationRevision: number
		readonly evaluationId: string
		readonly repositoryRoot: string
		readonly taskId: string
		readonly check: CommittedSubjectCheckDefinition
		readonly manager: CommandJobManager
		readonly evidenceDestination: string
		readonly waitBudgetMs: number
	}): Promise<BroCandidateLaunchResult> {
		const refuseLaunch = (
			stage: "authorization" | "launch" | "capture",
			reason: BroCandidateLaunchRefusalReason,
			detail: string,
			result: CommittedSubjectQualificationResult | null = null,
		): BroCandidateLaunchResult => ({ kind: "refused", stage, reason, detail, result })

		const baseline = this.baseline
		const authorization = this.authorization
		if (baseline === null) return refuseLaunch("authorization", "baseline_not_established", "no baseline epoch")
		if (authorization === null)
			return refuseLaunch("authorization", "authorization_unknown", "no current comparison authorization")
		if (this.supersededEvaluationIds.has(input.evaluationId)) {
			return refuseLaunch("authorization", "authorization_superseded", input.evaluationId)
		}
		if (authorization.revision !== input.authorizationRevision || authorization.evaluationId !== input.evaluationId) {
			return refuseLaunch(
				"authorization",
				"authorization_unknown",
				`presented revision=${input.authorizationRevision} evaluation=${input.evaluationId}; current revision=${authorization.revision} evaluation=${authorization.evaluationId}`,
			)
		}
		if (authorization.epoch !== baseline.epoch) {
			return refuseLaunch(
				"authorization",
				"authorization_epoch_stale",
				`auth epoch ${authorization.epoch} baseline epoch ${baseline.epoch}`,
			)
		}
		if (authorization.requiredAssurance !== this.assurance) {
			return refuseLaunch("authorization", "assurance_not_admitted", authorization.requiredAssurance)
		}
		if (computeCommittedSubjectCheckDefinitionDigest(input.check) !== input.check.definitionDigest) {
			return refuseLaunch(
				"authorization",
				"check_definition_not_established",
				"host check definition digest does not follow from its content",
			)
		}
		const normalizedSelection = [...input.check.testSelection].map((entry) => entry.replace(/^\.\//, "")).sort()
		if (
			input.check.checkId !== baseline.checkId ||
			input.check.familyId !== baseline.checkFamilyId ||
			input.check.definitionDigest !== baseline.checkDefinitionDigest ||
			input.check.executableDigest !== baseline.executableDigest
		) {
			return refuseLaunch(
				"authorization",
				"incompatible_check_or_runner",
				`${input.check.checkId}/${input.check.executableDigest.slice(0, 12)}`,
			)
		}
		if (canonicalJson(normalizedSelection) !== canonicalJson(baseline.selection)) {
			return refuseLaunch("authorization", "incompatible_selection", canonicalJson(normalizedSelection))
		}
		if (resolve(input.repositoryRoot) !== baseline.repositoryRoot) {
			return refuseLaunch(
				"authorization",
				"incompatible_repository",
				`${input.repositoryRoot} vs ${baseline.repositoryRoot}`,
			)
		}
		if (this.occurrences.has(authorization.evaluationId)) {
			return refuseLaunch("authorization", "candidate_occurrence_already_used", authorization.evaluationId)
		}
		if (usableObligationBinding(authorization.obligation) === null) {
			return refuseLaunch(
				"authorization",
				"scope_unsupported",
				"the comparison authorization carries no complete obligation association",
			)
		}
		const launchEventSequence = this.nextEventSequence()
		const occurrence: BroOccurrenceRecord = {
			evaluationId: authorization.evaluationId,
			authorizationRevision: authorization.revision,
			epoch: authorization.epoch,
			candidateCommitOid: authorization.candidateCommitOid,
			candidateTreeOid: authorization.candidateTreeOid,
			invocationId: authorization.candidateInvocationId,
			taskId: input.taskId,
			authorizationEventSequence: authorization.authorizedEventSequence,
			launchEventSequence,
			jobId: null,
			manifestPath: null,
			anchorId: null,
			observationId: null,
			terminal: null,
			capturedEventSequence: null,
			status: "launching",
		}
		this.occurrences.set(authorization.evaluationId, occurrence)
		let result: CommittedSubjectQualificationResult
		try {
			result = await runCommittedSubjectQualification({
				invocationId: authorization.candidateInvocationId,
				taskId: input.taskId,
				repositoryRoot: input.repositoryRoot,
				revision: authorization.candidateCommitOid,
				check: input.check,
				manager: input.manager,
				evidenceDestination: input.evidenceDestination,
				waitBudgetMs: input.waitBudgetMs,
				onExecutionStarted: (observation) => {
					occurrence.jobId = observation.jobId
				},
			})
		} catch (error) {
			occurrence.status = "refused"
			return refuseLaunch("launch", "producer_invocation_failed", error instanceof Error ? error.message : String(error))
		}
		if (result.invocationId !== authorization.candidateInvocationId) {
			occurrence.status = "refused"
			return refuseLaunch(
				"launch",
				"candidate_invocation_mismatch",
				`${result.invocationId} is not the authorized invocation`,
				result,
			)
		}
		if (
			result.subject === null ||
			result.subject.commitOid !== authorization.candidateCommitOid ||
			result.subject.treeOid !== authorization.candidateTreeOid
		) {
			occurrence.status = "refused"
			return refuseLaunch(
				"launch",
				"candidate_source_mismatch",
				result.subject === null
					? "producer resolved no subject"
					: `${result.subject.commitOid}/${result.subject.treeOid}`,
				result,
			)
		}
		if (result.checkId !== baseline.checkId || result.checkDefinitionDigest !== baseline.checkDefinitionDigest) {
			occurrence.status = "refused"
			return refuseLaunch(
				"launch",
				"incompatible_check_or_runner",
				`${result.checkId}/${result.checkDefinitionDigest.slice(0, 12)}`,
				result,
			)
		}
		if (result.execution === null) {
			occurrence.status = "refused"
			return refuseLaunch("launch", "producer_execution_unavailable", `${result.outcome}/${result.cause}`, result)
		}
		if (occurrence.jobId === null || occurrence.jobId !== result.execution.jobId) {
			occurrence.status = "refused"
			return refuseLaunch(
				"launch",
				"candidate_job_unobserved",
				`observed job=${String(occurrence.jobId)} result job=${result.execution.jobId}`,
				result,
			)
		}
		if (result.evidence === null) {
			occurrence.status = "refused"
			return refuseLaunch("launch", "evidence_manifest_absent", `${result.outcome}/${result.cause}`, result)
		}
		const terminal: BroObservedTerminalFact = {
			jobId: result.execution.jobId,
			terminalState: result.execution.terminalState,
			exitCode: result.execution.exitCode,
			signal: result.execution.terminationSignal,
			timeout: result.execution.timeout,
			cancelled: result.execution.cancelled,
		}
		const expectation: BroObservationExpectation = {
			role: "subject",
			invocationId: authorization.candidateInvocationId,
			taskId: input.taskId,
			repositoryRoot: input.repositoryRoot,
			commitOid: authorization.candidateCommitOid,
			treeOid: authorization.candidateTreeOid,
			check: input.check,
			terminal,
			assurance: this.assurance,
		}
		const admission = this.captureObservationInternal(
			{ expectation, manifestPath: result.evidence.manifestPath },
			{
				evaluationId: authorization.evaluationId,
				authorizationRevision: authorization.revision,
				epoch: authorization.epoch,
				jobId: result.execution.jobId,
				invocationId: authorization.candidateInvocationId,
				launchEventSequence,
			},
		)
		if (admission.kind !== "admitted_observation") {
			occurrence.status = "refused"
			return refuseLaunch("capture", admission.reason, admission.detail, result)
		}
		const binding = admission.binding
		occurrence.status = "captured"
		occurrence.manifestPath = binding.manifestPath
		occurrence.anchorId = binding.anchor.anchorId
		occurrence.observationId = binding.observation.observationId
		occurrence.terminal = terminal
		occurrence.capturedEventSequence = binding.capturedEventSequence
		const launch: BroCandidateLaunchObservation = Object.freeze({
			evaluationId: authorization.evaluationId,
			authorizationRevision: authorization.revision,
			epoch: authorization.epoch,
			invocationId: authorization.candidateInvocationId,
			jobId: result.execution.jobId,
			launchEventSequence,
			capturedEventSequence: binding.capturedEventSequence,
			manifestPath: binding.manifestPath,
			anchorId: binding.anchor.anchorId,
			observationId: binding.observation.observationId,
			terminal: deepFreeze(deepClone(terminal)),
		})
		return { kind: "captured", binding, launch, result }
	}

	/**
	 * ADMIT an ordered BASELINE/SUBJECT pair as EVIDENCE.
	 *
	 * One coherent snapshot of the trusted state is taken first, then the exact ordered
	 * evidence is compared against it: the current epoch and immutable baseline
	 * observation identity, the CURRENT authorization revision and its evaluation
	 * occurrence, the authorized candidate source and invocation, the complete required
	 * inventory, and the compatibility facts (repository, check, runner, selection,
	 * policy, assurance).
	 *
	 * The answer is evidence input for the comparison relation. It is not a verdict, it
	 * issues no absolute or relative credit, and it performs no settlement.
	 */
	admitPairedEvidence(input: {
		readonly baseline: BroObservationBinding
		readonly candidate: BroObservationBinding
		readonly authorizationRevision: number
		readonly evaluationId: string
	}): BroPairedAdmission {
		// ONE coherent snapshot of the current trusted state.
		const baseline = this.baseline
		const authorization = this.authorization
		if (baseline === null) return refusePair("baseline_not_established", "no baseline epoch", "stale_or_foreign_authority")
		if (authorization === null)
			return refusePair("authorization_unknown", "no current comparison authorization", "stale_or_foreign_authority")
		if (this.supersededEvaluationIds.has(input.evaluationId)) {
			return refusePair("authorization_superseded", input.evaluationId, "stale_or_foreign_authority")
		}
		if (authorization.revision !== input.authorizationRevision || authorization.evaluationId !== input.evaluationId) {
			return refusePair(
				"authorization_unknown",
				`presented revision=${input.authorizationRevision} evaluation=${input.evaluationId}; current revision=${authorization.revision} evaluation=${authorization.evaluationId}`,
				"stale_or_foreign_authority",
			)
		}
		if (authorization.epoch !== baseline.epoch)
			return refusePair(
				"authorization_epoch_stale",
				`auth epoch ${authorization.epoch} baseline epoch ${baseline.epoch}`,
				"stale_or_foreign_authority",
			)
		if (authorization.requiredAssurance !== this.assurance)
			return refusePair("assurance_not_admitted", authorization.requiredAssurance)

		if (input.baseline.role !== "baseline")
			return refusePair("observation_role_mismatch", `baseline role=${input.baseline.role}`)
		if (input.candidate.role !== "subject")
			return refusePair("observation_role_mismatch", `candidate role=${input.candidate.role}`)
		const resolvedBindings: { baseline?: BroObservationBinding; candidate?: BroObservationBinding } = {}
		for (const [label, binding] of [
			["baseline", input.baseline],
			["candidate", input.candidate],
		] as const) {
			if (binding.assurance !== this.assurance) return refusePair("assurance_not_admitted", `${label}:${binding.assurance}`)
			const resolved = this.resolveCanonicalRecord(binding)
			if ("refusal" in resolved) {
				const mapped: BroPairAdmissionRefusalReason =
					resolved.refusal === "observation_identity_mismatch"
						? "observation_identity_mismatch"
						: "observation_not_host_bound"
				return refusePair(
					mapped,
					`${label}:${binding.anchor?.anchorId ?? "unknown anchor"}`,
					"stale_or_foreign_authority",
				)
			}
			if (label === "baseline") resolvedBindings.baseline = resolved.record.binding
			else resolvedBindings.candidate = resolved.record.binding
		}
		const baselineBinding = resolvedBindings.baseline as BroObservationBinding
		const candidateBinding = resolvedBindings.candidate as BroObservationBinding
		if (!baseline.acceptedAnchorIds.includes(baselineBinding.anchor.anchorId)) {
			return refusePair(
				"baseline_observation_mismatch",
				`anchor ${baselineBinding.anchor.anchorId} was not established as the current baseline`,
				"stale_or_foreign_authority",
			)
		}
		if (baselineBinding.observation.observationId !== baseline.observationId) {
			return refusePair(
				"baseline_observation_mismatch",
				baselineBinding.observation.observationId,
				"stale_or_foreign_authority",
			)
		}
		if (baselineBinding.observation.observationId !== authorization.baselineObservationId) {
			return refusePair(
				"baseline_observation_mismatch",
				"authorization names a different baseline observation",
				"stale_or_foreign_authority",
			)
		}
		const candidate = candidateBinding.observation
		if (
			candidate.subjectCommitOid !== authorization.candidateCommitOid ||
			candidate.subjectTreeOid !== authorization.candidateTreeOid
		) {
			return refusePair("candidate_source_mismatch", `${candidate.subjectCommitOid}/${candidate.subjectTreeOid}`)
		}
		if (candidateBinding.invocationId !== authorization.candidateInvocationId) {
			return refusePair(
				"candidate_invocation_mismatch",
				`${candidateBinding.invocationId} is not the authorized invocation`,
			)
		}
		if (baseline.invocationIds.includes(candidateBinding.invocationId) || baseline.jobIds.includes(candidateBinding.jobId)) {
			return refusePair("candidate_reuses_baseline_invocation", candidateBinding.invocationId)
		}
		const occurrence = this.occurrences.get(authorization.evaluationId)
		if (occurrence === undefined || occurrence.status !== "captured") {
			return refusePair(
				"evaluation_occurrence_unbound",
				`no captured launch occurrence for evaluation ${authorization.evaluationId}`,
				"stale_or_foreign_authority",
			)
		}
		if (
			occurrence.evaluationId !== authorization.evaluationId ||
			occurrence.authorizationRevision !== authorization.revision ||
			occurrence.epoch !== baseline.epoch ||
			occurrence.candidateCommitOid !== authorization.candidateCommitOid ||
			occurrence.candidateTreeOid !== authorization.candidateTreeOid ||
			occurrence.invocationId !== authorization.candidateInvocationId ||
			occurrence.anchorId !== candidateBinding.anchor.anchorId ||
			occurrence.observationId !== candidate.observationId ||
			occurrence.jobId !== candidateBinding.jobId ||
			occurrence.launchEventSequence <= authorization.authorizedEventSequence ||
			occurrence.capturedEventSequence === null ||
			occurrence.capturedEventSequence <= occurrence.launchEventSequence ||
			occurrence.terminal === null ||
			!terminalFactsAgree(occurrence.terminal, candidateBinding.terminal)
		) {
			return refusePair(
				"evaluation_occurrence_mismatch",
				`candidate binding is not the occurrence captured for evaluation ${authorization.evaluationId}`,
				"stale_or_foreign_authority",
			)
		}
		if (candidate.repositoryRoot !== baseline.repositoryRoot) {
			return refusePair("incompatible_repository", `${baseline.repositoryRoot} vs ${candidate.repositoryRoot}`)
		}
		if (
			candidate.checkId !== baseline.checkId ||
			candidate.checkFamilyId !== baseline.checkFamilyId ||
			candidate.checkDefinitionDigest !== baseline.checkDefinitionDigest ||
			candidate.executableDigest !== baseline.executableDigest
		) {
			return refusePair("incompatible_check_or_runner", `${candidate.checkId}/${candidate.executableDigest.slice(0, 12)}`)
		}
		if (canonicalJson(candidate.selection) !== canonicalJson(baseline.selection)) {
			return refusePair("incompatible_selection", canonicalJson(candidate.selection))
		}
		if (candidate.policyRevision !== baseline.policyRevision) {
			return refusePair("incompatible_policy", `${baseline.policyRevision} vs ${candidate.policyRevision}`)
		}

		const candidateKeys = new Map(candidate.cases.map((row) => [row.key, row] as const))
		const required = new Set(baseline.requiredInventory)
		for (const key of required) {
			if (!candidateKeys.has(key)) {
				return refusePair("required_case_missing", `required case ${key} was not executed by the candidate`)
			}
		}
		const additionalKeys = [...candidateKeys.keys()].filter((key) => !required.has(key))
		if (additionalKeys.length > 0 && !authorization.admitsNewCases) {
			return refusePair(
				"unauthorized_additional_case",
				`${additionalKeys.length} case(s) outside the closed baseline inventory`,
			)
		}
		if (candidateBinding.completion !== "completed_all_pass" && candidateBinding.completion !== "completed_with_failures") {
			return refusePair("candidate_not_completed_evidence", String(candidateBinding.completion))
		}

		const baselineRows = new Map(baselineBinding.observation.cases.map((row) => [row.key, row] as const))
		const orderedKeys = [...required, ...additionalKeys].sort()
		const cases: BroPairedCaseEvidence[] = orderedKeys.map((key) => {
			// An ADDITIVE key was never observed on the baseline side: it is `absent`,
			// never silently treated as a baseline pass.
			const baseRow = baselineRows.get(key) ?? null
			const candidateRow = candidateKeys.get(key)
			if (candidateRow === undefined) {
				throw new Error(`admitted candidate inventory lost case ${key}`)
			}
			const baselineOutcome = baseRow === null ? ("absent" as const) : baseRow.outcome
			const baselineFailure = baseRow === null ? null : baseRow.failure
			return {
				key,
				identity: candidateRow.identity,
				baselineOutcome,
				baselineFailure,
				candidateOutcome: candidateRow.outcome,
				candidateFailure: candidateRow.failure,
				failureEquivalence: broFailureEquivalence(
					baselineOutcome,
					baselineFailure,
					candidateRow.outcome,
					candidateRow.failure,
				),
			}
		})
		const sequence = this.nextEventSequence()
		this.admittedPairEventSequences.push(sequence)
		const handoff: BroPairedEvidenceHandoff = deepFreeze({
			kind: "admitted_pair_evidence",
			schema: BRO_OBSERVATION_SCHEMA,
			policyRevision: BRO_OBSERVATION_POLICY_REVISION,
			epoch: baseline.epoch,
			authorizationRevision: authorization.revision,
			evaluationId: authorization.evaluationId,
			baselineObservationId: baseline.observationId,
			candidateObservationId: candidate.observationId,
			obligation: authorization.obligation,
			baseline: baselineBinding,
			candidate: candidateBinding,
			requiredInventory: [...baseline.requiredInventory],
			inventoryPolicy: additionalKeys.length > 0 ? "authorized_additive" : "closed",
			admittedCaseKeys: orderedKeys,
			cases,
			stability: baseline.stability,
			admissionEventSequence: sequence,
			assurance: BRO_ASSURANCE_CLASS,
			authorityClass: "in_process_host_authority_v1",
			absoluteCredit: "not_issued",
			settlement: "not_performed",
			limits: {
				reportProvenance: "NOT_ESTABLISHED",
				osIsolation: "NOT_ESTABLISHED",
				continuousIntegrity: "NOT_ESTABLISHED",
				durableCrossRestartIntegrity: "NOT_ESTABLISHED",
			},
		})
		this.admittedPairs.set(authorization.evaluationId, handoff)
		return { kind: "admitted", handoff }
	}

	/**
	 * ACT-CLINEMM-VE-BRQ-04-C3-C1 — RESOLVE THE OWNED SETTLEMENT EVIDENCE.
	 *
	 * The settlement mapping boundary consumes ONLY what this returns. It re-resolves
	 * from the authority's OWN canonical records and the currently admitted pair:
	 * the exact canonical baseline/candidate bindings, REVALIDATED against retained
	 * manifest and structured artifact bytes at THIS moment; the bounded
	 * repeat-consistency evidence of BOTH sides DERIVED from owned records (accepted
	 * baseline anchors; captured candidate occurrences of the same approved scope in
	 * this epoch); the obligation association bound to the authorization; and the
	 * observed environment identity shared by both sides. The presented `consuming`
	 * association is VALIDATED against the stored binding — it never creates
	 * authority and never fills a field.
	 */
	resolveSettlementEvidence(input: {
		readonly consuming: BroObligationBindingRef
	}): BroSettlementEvidenceResolution {
		const refuse = (
			reason: BroSettlementEvidenceRefusalReason,
			detail: string,
		): BroSettlementEvidenceResolution => ({ kind: "refused", reason, detail })
		const baseline = this.baseline
		const authorization = this.authorization
		if (baseline === null) return refuse("baseline_not_established", "no baseline epoch")
		if (authorization === null) return refuse("authorization_unknown", "no current comparison authorization")
		if (this.supersededEvaluationIds.has(authorization.evaluationId)) {
			return refuse("authorization_superseded", authorization.evaluationId)
		}
		if (authorization.epoch !== baseline.epoch) {
			return refuse("authorization_epoch_stale", `auth epoch ${authorization.epoch} baseline epoch ${baseline.epoch}`)
		}
		if (authorization.requiredAssurance !== this.assurance) {
			return refuse("assurance_not_admitted", authorization.requiredAssurance)
		}
		const consuming = usableObligationBinding(input.consuming)
		if (consuming === null) return refuse("obligation_binding_mismatch", "incomplete consuming association")
		if (!sameObligationBinding(authorization.obligation, consuming)) {
			return refuse(
				"obligation_binding_mismatch",
				`bound ${authorization.obligation.itemId}@${authorization.obligation.requestRevision} is not the consuming request`,
			)
		}
		const handoff = this.admittedPairs.get(authorization.evaluationId)
		if (handoff === undefined) {
			// A previously admitted pair whose evaluation has since been SUPERSEDED is
			// reported as a superseded authorization, not as an absent pair.
			for (const admittedEvaluationId of this.admittedPairs.keys()) {
				if (this.supersededEvaluationIds.has(admittedEvaluationId)) {
					return refuse("authorization_superseded", admittedEvaluationId)
				}
			}
			return refuse("pair_not_admitted", `no admitted pair for evaluation ${authorization.evaluationId}`)
		}
		if (
			handoff.evaluationId !== authorization.evaluationId ||
			handoff.authorizationRevision !== authorization.revision ||
			handoff.epoch !== baseline.epoch
		) {
			return refuse("pair_not_admitted", `no admitted pair for evaluation ${authorization.evaluationId}`)
		}
		const resolvedBaseline = this.resolveCanonicalRecord(handoff.baseline)
		if ("refusal" in resolvedBaseline) {
			return refuse("observation_not_host_bound", `baseline:${resolvedBaseline.refusal}`)
		}
		const resolvedCandidate = this.resolveCanonicalRecord(handoff.candidate)
		if ("refusal" in resolvedCandidate) {
			return refuse("observation_not_host_bound", `candidate:${resolvedCandidate.refusal}`)
		}
		const baselineBinding = resolvedBaseline.record.binding
		const candidateBinding = resolvedCandidate.record.binding
		if (
			stableCanonical(baselineBinding) !== stableCanonical(handoff.baseline) ||
			stableCanonical(candidateBinding) !== stableCanonical(handoff.candidate)
		) {
			return refuse("observation_identity_mismatch", "the admitted pair no longer names the owned canonical records")
		}
		if (
			baselineBinding.observation.observationId !== baseline.observationId ||
			baselineBinding.observation.observationId !== authorization.baselineObservationId ||
			!baseline.acceptedAnchorIds.includes(baselineBinding.anchor.anchorId)
		) {
			return refuse("observation_identity_mismatch", "the admitted baseline is not an accepted baseline anchor")
		}
		const occurrence = this.occurrences.get(authorization.evaluationId)
		if (
			occurrence === undefined ||
			occurrence.status !== "captured" ||
			occurrence.authorizationRevision !== authorization.revision ||
			occurrence.epoch !== baseline.epoch ||
			occurrence.candidateCommitOid !== authorization.candidateCommitOid ||
			occurrence.candidateTreeOid !== authorization.candidateTreeOid ||
			occurrence.invocationId !== authorization.candidateInvocationId ||
			occurrence.anchorId !== candidateBinding.anchor.anchorId ||
			occurrence.observationId !== candidateBinding.observation.observationId ||
			occurrence.jobId !== candidateBinding.jobId
		) {
			return refuse(
				"pair_not_admitted",
				`the candidate occurrence is not the captured occurrence of evaluation ${authorization.evaluationId}`,
			)
		}
		const baselineObservation = baselineBinding.observation
		const baselineRepeat: { observationIds: string[]; invocationIds: string[]; jobIds: string[] } = {
			observationIds: [],
			invocationIds: [],
			jobIds: [],
		}
		for (const anchorId of baseline.acceptedAnchorIds) {
			const record = this.canonicalRecords.get(anchorId)
			if (record === undefined) return refuse("observation_not_host_bound", `baseline repeat ${anchorId}`)
			const revalidated = this.resolveCanonicalRecord(record.binding)
			if ("refusal" in revalidated) return refuse("observation_not_host_bound", `baseline repeat ${anchorId}`)
			baselineRepeat.observationIds.push(record.binding.observation.observationId)
			baselineRepeat.invocationIds.push(record.binding.invocationId)
			baselineRepeat.jobIds.push(record.binding.jobId)
		}
		const candidateRepeat: { observationIds: string[]; invocationIds: string[]; jobIds: string[] } = {
			observationIds: [],
			invocationIds: [],
			jobIds: [],
		}
		for (const captured of this.occurrences.values()) {
			if (captured.status !== "captured") continue
			if (captured.epoch !== baseline.epoch) continue
			if (captured.candidateCommitOid !== authorization.candidateCommitOid) continue
			if (captured.candidateTreeOid !== authorization.candidateTreeOid) continue
			if (captured.anchorId === null || captured.observationId === null || captured.jobId === null) continue
			const record = this.canonicalRecords.get(captured.anchorId)
			if (record === undefined) continue
			if (!sameApprovedObservationScope(record.binding.observation, baselineObservation)) continue
			const revalidated = this.resolveCanonicalRecord(record.binding)
			if ("refusal" in revalidated) continue
			candidateRepeat.observationIds.push(record.binding.observation.observationId)
			candidateRepeat.invocationIds.push(record.binding.invocationId)
			candidateRepeat.jobIds.push(record.binding.jobId)
		}
		if (!candidateRepeat.invocationIds.includes(candidateBinding.invocationId)) {
			return refuse("pair_not_admitted", "the current candidate occurrence is not part of its own scope repeat")
		}
		const environmentIdentity = `bro-owned-environment:${baselineObservation.policyRevision}:${baselineObservation.executableDigest}:${baselineObservation.checkDefinitionDigest}`
		return {
			kind: "resolved",
			evidence: deepFreeze(
				deepClone({
					handoff,
					baselineRepeat,
					candidateRepeat,
					obligation: authorization.obligation,
					environmentIdentity,
					assurance: BRO_ASSURANCE_CLASS,
					retainedEvidenceReverified: true,
				}),
			) as unknown as BroOwnedSettlementEvidence,
		}
	}
}

/** Two observations describe the same approved repository/check/runner/policy scope. */
function sameApprovedObservationScope(left: BroObservationContent, right: BroObservationContent): boolean {
	return (
		left.repositoryRoot === right.repositoryRoot &&
		left.checkId === right.checkId &&
		left.checkFamilyId === right.checkFamilyId &&
		left.checkDefinitionDigest === right.checkDefinitionDigest &&
		left.executableDigest === right.executableDigest &&
		left.policyRevision === right.policyRevision &&
		canonicalJson(left.selection) === canonicalJson(right.selection)
	)
}

/**
 * Compare two failure signatures.
 *
 * Two KNOWN signatures compare by canonical digest. An UNKNOWN signature is never
 * forced equal or unequal to anything: it yields `unknown`. A case that fails on one
 * side only is `not_applicable` (there is no signature pair to compare).
 */
export function broFailureEquivalence(
	baselineOutcome: "pass" | "fail" | "absent",
	baselineFailure: BroFailureSignature | null,
	candidateOutcome: "pass" | "fail",
	candidateFailure: BroFailureSignature | null,
): BroFailureEquivalence {
	if (baselineOutcome !== "fail" || candidateOutcome !== "fail") return "not_applicable"
	if (baselineFailure === null || candidateFailure === null) return "unknown"
	if (baselineFailure.kind !== "known" || candidateFailure.kind !== "known") return "unknown"
	return baselineFailure.digest === candidateFailure.digest ? "known_equal" : "known_different"
}
