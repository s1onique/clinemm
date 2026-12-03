/**
 * ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — isolated CEL evaluation worker.
 *
 * The worker is a SEPARATE PROCESS. It is the only place where a policy
 * expression is evaluated, and the parent enforces the evaluation budget by
 * killing this process. A policy therefore cannot keep the host alive by
 * looping, and the host stays responsive while the worker is being torn down.
 *
 * Protocol (stdin -> stdout, one JSON object per line):
 *
 *   request : {"source": "<cel>", "input": {...}, "workload": "<id>"}
 *   events  : {"event":"eval-start"}
 *             {"event":"result","value":<json>}
 *             {"event":"error","message":"..."}
 *
 * The "eval-start" event is emitted AFTER the environment is built and BEFORE
 * the expression is evaluated. It is the proof that evaluation BEGAN, which a
 * post-return elapsed-time measurement cannot establish.
 *
 * The worker registers NO host functions and NO extension functions. The
 * environment contains only the CEL built-ins and the declared input schema.
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { Environment } from "@marcbachmann/cel-js"

const here = dirname(fileURLToPath(import.meta.url))
const schemas = JSON.parse(readFileSync(join(here, "schemas.json"), "utf8"))

/**
 * Digest of the schema this worker actually loaded.
 *
 * The parent reports the digest of the schema it checked the policy against.
 * If the two differ, the checker and the evaluator are looking at DIFFERENT
 * contracts, and no equivalence can be claimed. The parent compares them.
 */
const schemaDigest = createHash("sha256").update(JSON.stringify(schemas)).digest("hex")

/**
 * Build a CLOSED environment for one workload.
 *
 * `unlistedVariablesAreDyn: false` means an identifier that is not declared
 * is a compile-time error rather than a dynamic value, so a policy cannot
 * reach a host binding by naming it.
 */
const buildEnvironment = (workload) => {
  const spec = schemas[workload]
  if (!spec) throw new Error(`unknown workload ${workload}`)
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
    env = buildEnvironment(request.workload)
  } catch (error) {
    emit({ event: "error", message: String(error?.message ?? error) })
    process.exit(2)
  }
  // The schema digest the evaluator is bound to, so the parent can prove the
  // checker and the evaluator share one contract.
  emit({ event: "schema", digest: schemaDigest })
  // Proof that evaluation BEGAN, emitted before the expression runs.
  emit({ event: "eval-start" })
  let value
  try {
    value = env.evaluate(request.source, { h: request.input })
  } catch (error) {
    emit({ event: "error", message: String(error?.message ?? error).slice(0, 400) })
    process.exit(3)
  }
  emit({ event: "result", value })
  process.exit(0)
})
