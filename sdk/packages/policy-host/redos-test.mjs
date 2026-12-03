import { Environment } from "@marcbachmann/cel-js"
const env = new Environment({ unlistedVariablesAreDyn: false })
env.registerVariable("h", { schema: { measurementAvailable: "bool", pressureHigh: "bool", experimentActive: "bool", atWorkBoundary: "bool" } })
for (const n of [30, 40, 60]) {
  const src = `"${"a".repeat(n)}!".matches("^(a+)+$") ? "COMPACT" : "USE_DEFAULT"`
  const c = env.check(src)
  const t = performance.now()
  let v = null
  try { v = env.evaluate(src, { h: {measurementAvailable:true,pressureHigh:true,experimentActive:false,atWorkBoundary:false} }) } catch (e) { v = "ERR:"+e.message }
  console.log(n, "valid:", c.valid, "type:", c.type, "value:", v, "ms:", (performance.now()-t).toFixed(1))
}
