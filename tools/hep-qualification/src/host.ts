/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — trusted-host input contract.
 *
 * The host owns the input contract. It is enforced BEFORE any policy is
 * evaluated, so an unknown field, a wrongly typed field or a missing required
 * field can never reach an evaluator.
 *
 * This is deliberately HOST enforcement, not a language guarantee: cel-js
 * exposes no static type checker, so a language-level guarantee is not
 * available for CEL. The distinction is recorded per witness in
 * VERIFICATION-WITNESSES.md.
 */

export type InputFieldType = "boolean" | "string" | "string[]" | "record[]"

export interface InputFieldSpec {
	readonly type: InputFieldType
	readonly required: boolean
	/** Fields of a record[] element. */
	readonly elementFields?: Record<string, InputFieldType>
}

export const INPUT_CONTRACTS: Record<string, Record<string, InputFieldSpec>> = {
	"A.compaction": {
		measurementAvailable: { type: "boolean", required: true },
		pressureHigh: { type: "boolean", required: true },
		experimentActive: { type: "boolean", required: true },
		atWorkBoundary: { type: "boolean", required: true },
	},
	"B.knowledge": {
		records: {
			type: "record[]",
			required: true,
			elementFields: {
				id: "string",
				relevant: "boolean",
				verified: "boolean",
				applicable: "boolean",
				notes: "string[]",
			},
		},
	},
	"C.scheduling": {
		items: {
			type: "record[]",
			required: true,
			elementFields: {
				id: "string",
				completed: "boolean",
				blocked: "boolean",
				prerequisitesMet: "boolean",
			},
		},
	},
}

export type InputRejectionReason =
	| "unknown_input_field"
	| "invalid_input_type"
	| "missing_required_input"
	| "invalid_contract_version"

export interface InputRejection {
	readonly ok: false
	readonly reason: InputRejectionReason
	readonly detail: string
}

export interface InputAccepted {
	readonly ok: true
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

const matchesType = (value: unknown, type: InputFieldType): boolean => {
	switch (type) {
		case "boolean":
			return typeof value === "boolean"
		case "string":
			return typeof value === "string"
		case "string[]":
			return Array.isArray(value) && value.every((v) => typeof v === "string")
		case "record[]":
			return Array.isArray(value) && value.every((v) => isRecord(v))
	}
}

/**
 * Validate an input payload against the workload contract.
 *
 * Unknown fields are REJECTED rather than ignored: a policy that silently
 * ignores an unrecognised field would make the hook contract ambiguous.
 */
export const validateInput = (workload: string, input: unknown): InputAccepted | InputRejection => {
	const contract = INPUT_CONTRACTS[workload]
	if (!contract) {
		return { ok: false, reason: "invalid_contract_version", detail: `unknown workload ${workload}` }
	}
	if (!isRecord(input)) {
		return { ok: false, reason: "invalid_input_type", detail: "input must be a record" }
	}
	for (const key of Object.keys(input)) {
		if (!(key in contract)) {
			return { ok: false, reason: "unknown_input_field", detail: key }
		}
	}
	for (const [key, spec] of Object.entries(contract)) {
		const value = input[key]
		if (value === undefined) {
			if (spec.required) {
				return { ok: false, reason: "missing_required_input", detail: key }
			}
			continue
		}
		if (!matchesType(value, spec.type)) {
			return { ok: false, reason: "invalid_input_type", detail: `${key} expected ${spec.type}` }
		}
		if (spec.type === "record[]" && spec.elementFields) {
			for (const [index, element] of (value as Record<string, unknown>[]).entries()) {
				for (const elementKey of Object.keys(element)) {
					if (!(elementKey in (spec.elementFields ?? {}))) {
						return {
							ok: false,
							reason: "unknown_input_field",
							detail: `${key}[${index}].${elementKey}`,
						}
					}
				}
				for (const [elementKey, elementType] of Object.entries(spec.elementFields)) {
					const elementValue = element[elementKey]
					if (elementValue === undefined) {
						return { ok: false, reason: "missing_required_input", detail: `${key}[${index}].${elementKey}` }
					}
					if (!matchesType(elementValue, elementType)) {
						return {
							ok: false,
							reason: "invalid_input_type",
							detail: `${key}[${index}].${elementKey} expected ${elementType}`,
						}
					}
				}
			}
		}
	}
	return { ok: true }
}
