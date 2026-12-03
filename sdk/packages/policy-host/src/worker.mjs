/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — bounded CEL evaluator worker.
 *
 * The worker runs in a SEPARATE PROCESS. The host enforces the compile and
 * evaluation budgets by KILLING this process, so the budget is enforced
 * against a running evaluation rather than measured after it returned.
 *
 * The worker is the only place where a policy expression is evaluated. It
 * registers NO host functions and NO extension functions: the CEL environment
 * contains only the declared input schema and the CEL built-ins.
 *
 * Protocol (stdin -> stdout, one JSON object per line):
 *
 *   request : {"mode":"compile"|"evaluate","hook":"<id>","source":"<cel>","input":{...}}
 *   events  : {"event":"schema","digest":"<sha256>"}   REQUIRED, FIRST
 *             {"event":"compile","valid":true,"type":"string"}
 *             {"event":"compile","valid":false,"message":"..."}
 *             {"event":"eval-start"}                    REQUIRED before "result"
 *             {"event":"result","value":<json>,"evalMs":<number>}
 *             {"event":"error","message":"...","evalMs":<number>}
 *
 * The "eval-start" event is emitted AFTER the environment is built and BEFORE
 * the expression runs. It is the proof that evaluation BEGAN, which a
 * post-return elapsed-time measurement cannot establish.
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import v8 from "node:v8"
import { Environment } from "@marcbachmann/cel-js"

const here = dirname(fileURLToPath(import.meta.url))

/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the ENFORCED capability
 * surface.
 *
 * The evaluator's builtin registry is larger than the surface the host
 * admits against. The worker therefore ENFORCES the declared surface: a
 * policy that calls a function outside it is refused, so the executed
 * surface and the declared surface are the same set.
 *
 * The check is deliberately conservative (a lexical scan of call-shaped
 * identifiers): it may refuse a policy that would have been harmless, and
 * it never ACCEPTS a policy that reaches beyond the declared surface.
 */
const callShapedIdentifiers = (source) => {
  const found = new Set()
  for (const match of source.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)) {
    found.add(match[1])
  }
  return [...found].sort()
}

/**
 * Strip CEL comments before the capability scan.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W2): the capability scan is
 * LEXICAL, so a comment that merely mentions a function name would deny a
 * policy that never calls it. Comments are not code, so they are removed
 * first.
 *
 * The scan is string-aware: a `//` inside a string literal is not a
 * comment, and a quote inside a comment does not open a string.
 */
const stripComments = (source) => {
  let out = ""
  let index = 0
  let quote = null
  while (index < source.length) {
    const char = source[index]
    if (quote) {
      out += char
      if (char === "\\") {
        // Keep the escaped character verbatim.
        if (index + 1 < source.length) out += source[index + 1]
        index += 2
        continue
      }
      if (char === quote) quote = null
      index += 1
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      out += char
      index += 1
      continue
    }
    if (char === "/" && source[index + 1] === "/") {
      while (index < source.length && source[index] !== "\n") index += 1
      continue
    }
    out += char
    index += 1
  }
  return out
}

const enforceCapabilitySurface = (source, capabilities) => {
  const allowed = new Set(capabilities.functions ?? [])
  const used = callShapedIdentifiers(stripComments(source))
  const denied = used.filter((name) => !allowed.has(name))
  return { allowed: [...allowed].sort(), used, denied }
}

/**
 * Digest of the schema file this worker actually loaded, over the EXACT file
 * bytes. The host computes the same digest over the same bytes and compares
 * them: a mismatch means the checker and the evaluator are looking at
 * DIFFERENT contracts, and no equivalence can be claimed.
 */
const schemaBytes = readFileSync(join(here, "schemas.json"))
const schemaDigest = createHash("sha256").update(schemaBytes).digest("hex")
const schemas = JSON.parse(schemaBytes.toString("utf8"))

/**
 * Build a CLOSED environment for one hook.
 *
 * `unlistedVariablesAreDyn: false` means an identifier that is not declared
 * is a compile-time error rather than a dynamic value, so a policy cannot
 * reach a host binding by naming it.
 */
const buildEnvironment = (hook) => {
	const spec = schemas[hook]
	if (!spec) throw new Error(`unknown hook ${hook}`)
	const env = new Environment({ unlistedVariablesAreDyn: false })
	for (const [name, schema] of Object.entries(spec.types ?? {})) {
		env.registerType({ name, schema })
	}
	env.registerVariable("h", { schema: spec.variable })
	return env
}

/** JSON cannot carry BigInt; CEL ints are rendered as decimal strings. */
const jsonReplacer = (_key, value) => (typeof value === "bigint" ? value.toString() : value)

const emit = (event) => process.stdout.write(`${JSON.stringify(event, jsonReplacer)}\n`)

let raw = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
	raw += chunk
})
process.stdin.on("end", () => {
	let request
	try {
		request = JSON.parse(raw)
	} catch (error) {
		emit({ event: "error", message: `unparseable request: ${String(error)}` })
		process.exit(2)
	}
	let env
	try {
		env = buildEnvironment(request.hook)
	} catch (error) {
		emit({ event: "error", message: String(error?.message ?? error) })
		process.exit(2)
	}
	// The schema digest the evaluator is bound to, so the host can prove the
	// checker and the evaluator share one contract.
	//
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the evaluator also
	// REPORTS the capability surface it enforced, so the host can compare
	// the executed surface with the declared one and fail closed on drift.
	const spec = schemas[request.hook]
	const enforced = enforceCapabilitySurface(request.source, spec.capabilities ?? { functions: [] })
	emit({
		event: "schema",
		digest: schemaDigest,
		capabilities: {
			functions: enforced.allowed,
			features: [...(spec.capabilities?.features ?? [])].sort(),
		},
	})

	// COMPILE MODE: admission only. The static type check runs HERE, in the
	// child, so that a pathological expression cannot stall the host: the
	// parent enforces the compile budget by killing this process.
	if (request.mode === "compile") {
		const compileStarted = performance.now()
		if (enforced.denied.length > 0) {
			emit({
				event: "compile",
				valid: false,
				type: null,
				message: `capability_surface_violation: ${enforced.denied.join(",")}`,
				compileMs: performance.now() - compileStarted,
			})
			process.exit(4)
		}
		try {
			const check = env.check(request.source)
			emit({
				event: "compile",
				valid: check.valid === true,
				type: check.type ?? null,
				message: check.error?.message ? String(check.error.message).slice(0, 400) : null,
				compileMs: performance.now() - compileStarted,
			})
		} catch (error) {
			emit({
				event: "compile",
				valid: false,
				type: null,
				message: String(error?.message ?? error).slice(0, 400),
				compileMs: performance.now() - compileStarted,
			})
		}
		process.exit(0)
	}

	// MEMORY FACTS, measured inside the evaluator process.
	//
	// `heapLimit` is the V8 heap cap the host enforced on this child. `rss` is
	// the resident set size at the moment of the report. These are MEASUREMENTS,
	// not isolation claims: the child still runs as the same user, so it can
	// still reach the filesystem and the network unless an OS sandbox profile
	// is applied.
	emit({
		event: "mem",
		rss: process.memoryUsage().rss,
		heapLimit: v8.getHeapStatistics().heap_size_limit,
	})

	// Proof that evaluation BEGAN, emitted before the expression runs.
	emit({ event: "eval-start" })
	if (enforced.denied.length > 0) {
		emit({
			event: "error",
			message: `capability_surface_violation: ${enforced.denied.join(",")}`,
			evalMs: 0,
		})
		process.exit(4)
	}
	let value
	const evalStarted = performance.now()
	try {
		value = env.evaluate(request.source, { h: request.input })
	} catch (error) {
		emit({
			event: "error",
			message: String(error?.message ?? error).slice(0, 400),
			// EVALUATOR-side duration, so the host-visible latency and the
			// evaluator execution time can be reported separately.
			evalMs: performance.now() - evalStarted,
		})
		process.exit(3)
	}
	emit({ event: "result", value, evalMs: performance.now() - evalStarted })
	process.exit(0)
})
