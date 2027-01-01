import { readFileSync, writeFileSync } from 'node:fs'
const dir = process.argv[2]
const o = readFileSync(`${dir}/oracle-rows.fresh.txt`, 'utf8')
const p = readFileSync(`${dir}/admission-rows.fresh.txt`, 'utf8')
function parse(text, prefix) {
  const m = new Map()
  let dup = 0
  for (const line of text.split('\n')) {
    if (!line.startsWith(prefix)) continue
    const parts = line.split('|')
    const key = parts[1]
    if (m.has(key)) dup += 1
    m.set(key, Object.fromEntries(parts.slice(2).map((f) => [f.slice(0, f.indexOf('=')), f.slice(f.indexOf('=') + 1)])))
  }
  return { m, dup }
}
const O = parse(o, 'TL01C2|')
const P = parse(p, 'TL01C2P|')
const keys = [...new Set([...O.m.keys(), ...P.m.keys()])].sort()
const cols = ['route', 'admission', 'stage', 'reason', 'requirement_after']
const mismatches = []
for (const k of keys) {
  const a = O.m.get(k)
  const b = P.m.get(k)
  if (!a || !b) { mismatches.push({ key: k, field: 'missing', oracle: !!a, producer: !!b }); continue }
  for (const c of cols) if (a[c] !== b[c]) mismatches.push({ key: k, field: c, oracle: a[c], producer: b[c] })
}
const out = { oracleRows: O.m.size, producerRows: P.m.size, duplicates: { oracle: O.dup, producer: P.dup }, compared: keys.length, mismatches }
writeFileSync(`${dir}/strict_compare.json`, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({ oracleRows: out.oracleRows, producerRows: out.producerRows, compared: out.compared, mismatchCount: mismatches.length, first: mismatches.slice(0, 8) }))
