import fs from 'node:fs';
import { strict as assert } from 'node:assert';
const read = (file) => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), 'utf8'));
const write = (file,data) => fs.writeFileSync(new URL(file, import.meta.url), data);
const src = read('source-map.json');
const reg = read('capabilities.json');
const headings = read('documentation-headings.json');
assert.equal(src.schema_version, 1);
assert.equal(reg.schema_version, 1);
const hex = /^[a-f0-9]{40}$/;
const indexes = {};
for (const [repo, snapshot] of Object.entries(src.repositories)) {
  assert(hex.test(snapshot.commit));
  assert(hex.test(snapshot.tree));
  assert.equal(reg.repositories[repo].commit,snapshot.commit);
  assert.equal(reg.repositories[repo].tree,snapshot.tree);
  const index = new Map();
  for (const entry of snapshot.entries) {
    assert(!index.has(entry.path), 'duplicate path: ' + entry.path);
    assert(hex.test(entry.sha), 'invalid object ID: ' + entry.path);
    index.set(entry.path, entry);
  }
  indexes[repo] = index;
  for (const path of snapshot.unexpanded_directories) {
    assert.equal(index.get(path)?.type,'tree');
    assert(!snapshot.entries.some(e => e.path.startsWith(path + '/')));
  }
}
const docs = new Set();
assert.equal(headings.on.commit,reg.repositories.opencode.commit);
for (const v of headings.files) {
  assert(!docs.has(v.path));
  docs.add(v.path);
  assert.equal(indexes.opencode.get(v.path)?.sha,v.blob);
  for(const h of v.headings) assert(Number.isInteger(h.line) && h.line > 0);
}
const ids = new Set();
const states = new Set(['UNQUALIFIED','EQUIVALENT','CLINEMM_STRONGER','OPENCODE_STRONGER','PARTIAL_OVERLAP','DIFFERENT_SEMANTICS','CLINEMM_ONLY','OPENCODE_ONLY','NOT_COMPARABLE']);
for (const v of reg.capabilities) {
  assert(/^[a-z0-9]+([.-][a-z0-9]+)+$/.test(v.id));
  assert(!ids.has(v.id), 'duplicate capability: ' + v.id); ids.add(v.id);
  assert(states.has(v.comparison));
  assert(v.opencode.length + v.clinemm.length > 0, 'unanchored candidate: '+v.id);
  for (const repo of ['opencode','clinemm']) for (const a of v[repo]) {
    const node = indexes[repo].get(a.path);
    assert(node, 'unobserved anchor: ' + a.path);
    assert.equal(a.object_id,node.sha);
    assert.equal(a.object_type,node.type);
    if(a.kind==='DOC_READ_HEADING_INDEX') assert(repo==='opencode' && docs.has(a.path));
  }
  // This is a discovery-only seed. Refuse accidental promotion from path names.
  assert.equal(v.comparison,'UNQUALIFIED');
  assert.equal(v.opencode_availability,'UNKNOWN');
  assert.equal(v.clinemm_availability,'UNKNOWN');
  assert.equal(v.semantic_contract,null);
  assert.equal(v.qualification.length,0);
}
const csv = v => '"' + String(v ?? '').replaceAll('"','""') + '"';
const cols = ['id','domain','label','opencode_anchors','clinemm_anchors','comparison','opencode_availability','clinemm_availability','next_action'];
const tbl = reg.capabilities.map(v=>[v.id,v.domain,v.label,v.opencode.map(a=>a.path).join('; '),v.clinemm.map(a=>a.path).join('; '),v.comparison,v.opencode_availability,v.clinemm_availability,v.next_action]);
write('matrix.csv',[cols,...tbl].map(r=>r.map(csv).join(',')).join('\n')+'\n');
const safe = v => String(v).replaceAll('|','\\|').replaceAll('\n',' ');
const link = (repo,a) => {
  const x = reg.repositories[repo];
  const type = a.object_type==='tree'?'tree':'blob';
  return '['+safe(a.path)+'](https://github.com/'+x.repository+'/'+type+'/'+x.commit+'/'+a.path+')';
};
let md = '# CHP comparison discovery seed\n\n**NOT a parity or feature-availability assertion.** Paths are structural candidates; documentation headings are discovery evidence only. A missing candidate anchor does not imply absence.\n\n';
md += '| ID / capability | OpenCode candidate anchors | ClineMM candidate anchors | Comparison |\n|---|---|---|---|\n';
for(const v of reg.capabilities) md += '| '+v.id+' — '+safe(v.label)+' | '+(v.opencode.map(a=>link('opencode',a)).join('; ')||'UNMAPPED')+' | '+(v.clinemm.map(a=>link('clinemm',a)).join('; ')||'UNMAPPED')+' | '+v.comparison+' |\n';
write('matrix.md',md);
console.log(JSON.stringify({result:'PASS_SEED_CONSISTENCY_ONLY',capabilities:ids.size,paths:Object.fromEntries(Object.entries(indexes).map(([k,v])=>[k,v.size])),docFiles:docs.size,documentationHeadings:headings.files.reduce((n,x)=>n+x.headings.length,0)},null,2));
