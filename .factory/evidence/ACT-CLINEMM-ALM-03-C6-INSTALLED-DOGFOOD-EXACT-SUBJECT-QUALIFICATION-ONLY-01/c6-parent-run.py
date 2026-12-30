import subprocess, json, hashlib, pathlib, datetime, os
ROOT = pathlib.Path('/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm')
EV = ROOT/'.factory/evidence/ACT-CLINEMM-ALM-03-C6-INSTALLED-DOGFOOD-EXACT-SUBJECT-QUALIFICATION-ONLY-01'

def git(*a): return subprocess.check_output(['git',*a],cwd=ROOT,text=True).strip()

# Load-bearing roster (committed source + assets). Pinned by git blob OID AND
# worktree sha256 BEFORE and AFTER the run.
ROSTER = [
 "apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
 "apps/vscode/src/sdk/alm03c2.learn-decision-cutover.ts",
 "apps/vscode/src/sdk/alm03.learn-decision.ts",
 "apps/vscode/src/sdk/learn-decision-authority-elm.ts",
 "apps/vscode/src/sdk/__tests__/alm03c3.w2b.receiving-gate.test.ts",
 "tools/formal-verification/verification/alm03.total-learn-decision.dfy",
 "tools/formal-verification/verification/alm03.total-learn-decision.oracle.dfy",
 "apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js",
]
def snap():
    out={}
    for p in ROSTER:
        out[p]={
          'worktreeSha256': hashlib.sha256(pathlib.Path(ROOT/p).read_bytes()).hexdigest(),
          'gitBlobOid': git('rev-parse','HEAD:'+p),
        }
    return out

head=git('rev-parse','HEAD'); tree=git('rev-parse','HEAD^{tree}')
before=snap()
RUN=datetime.datetime.utcnow().isoformat()+'Z'
bun_env=dict(os.environ); bun_env['PATH']=os.path.expanduser('~/.bun/bin')+':'+bun_env.get('PATH','')
arms={
 'D': (['dafny','run','--target:py','alm03.total-learn-decision.oracle.dfy'], ROOT/'tools/formal-verification/verification', dict(os.environ)),
 'E': (['bun','run',str(EV/'c6-e-runner.ts')], ROOT/'apps/vscode', bun_env),
 'R': (['bunx','vitest','run','--config','vitest.config.ts','src/sdk/__tests__/alm03c3.w2b.receiving-gate.test.ts'], ROOT/'apps/vscode', bun_env),
}
captured={}
for name,(argv,cwd,env) in arms.items():
    p=subprocess.run(argv,cwd=cwd,env=env,capture_output=True,text=True,timeout=1800)
    captured[name]={'argv':argv,'cwd':str(cwd),'exit':p.returncode,
                    'stdoutSha256':hashlib.sha256(p.stdout.encode()).hexdigest(),
                    'stdout':p.stdout,'stderrTail':p.stderr[-400:]}
after=snap()

# Parse the ADMITTED stdout only. Never import expected/oracle values into R.
drows={}
for l in captured['D']['stdout'].splitlines():
    q=l.split('\t')
    if len(q)>=2 and q[1] in ('Execute','Refuse','Reformulate','Ordinary'): drows[q[0]]=q[1]
erows={}
for l in captured['E']['stdout'].splitlines():
    q=l.split('\t')
    if len(q)>=4 and q[1]=='directive' and q[2]=='elm_directive': erows[q[0]]=q[3]
trows=None
for l in captured['R']['stdout'].splitlines():
    if 'ALM03C3_W5_T_ARM ' in l: trows=json.loads(l.split('ALM03C3_W5_T_ARM ',1)[1])

# Declared oracle roster (parsed from the committed oracle source, not assumed).
orc=(ROOT/'tools/formal-verification/verification/alm03.total-learn-decision.oracle.dfy').read_text()
import re
declared=re.findall(r'NamedFacts\("([^"]+)"', orc)

cls={'execute':'Execute','refuse':'Refuse','reformulate':'Reformulate','ordinary':'Ordinary'}
keys=sorted(set(list(declared)+list(erows)+list(drows)))
cmp=[]
for k in keys:
    d=drows.get(k); e=cls.get(erows.get(k,'')); 
    cmp.append({'row':k,'declared':k in declared,'E':erows.get(k),'E_class':e,'D':d,'agree': (d==e) if (d is not None and e is not None) else False})
agree=sum(1 for c in cmp if c['agree'])
out={'act':'ACT-CLINEMM-ALM-03-C6','kind':'c6_parent_owned_correspondence_run','runAt':RUN,
 'pinnedHead':head,'pinnedTree':tree,
 'rosterBefore':before,'rosterAfter':after,'rosterUnchangedBeforeAfter': before==after,
 'arms':{k:{kk:vv for kk,vv in v.items() if kk!='stdout'} for k,v in captured.items()},
 'declaredVectors':len(declared),'declaredNames':declared,
 'D_rows':len(drows),'E_rows':len(erows),'R_tarm_rows': len(trows) if trows else 0,
 'E_vs_D':cmp,'E_vs_D_agree':agree,'E_vs_D_compared':sum(1 for c in cmp if c['E_class'] and c['D']),
 'limits':[
  'D arm is the freshly compiled Dafny oracle over the same declared pre-effect vectors; E arm is the compiled Elm via the normal production adapter; R arm is the real receiving-gate witness (real production seam, inert fixture).',
  'R imports no expected/oracle value: its assertion is the declared T-arm roster, not any oracle row.',
  'Fixture starts are not OS starts; nothing here is LIVE.',
  'V is the retained C3 evaluator relation re-run over the observed artifacts (see c6-v-evaluator.log); it is not a second implementation of the decision function.']}
json.dump(out,open(EV/'c6-parent-run.json','w'),indent=2)
lines=['ACT-CLINEMM-ALM-03-C6 W2 PARENT-OWNED CORRESPONDENCE RUN','runAt '+RUN,'pinnedHead '+head,'pinnedTree '+tree,
 'rosterUnchangedBeforeAfter '+str(before==after),'declaredVectors '+str(len(declared)),'']
for k,v in captured.items():
    lines.append(f"ARM {k}: exit={v['exit']} stdoutSha256={v['stdoutSha256'][:16]} argv={' '.join(v['argv'])}")
lines += ['',f"declared oracle vectors: {len(declared)}  D rows parsed: {len(drows)}  E rows parsed: {len(erows)}  R T-arm rows: {out['R_tarm_rows']}",'',
 'E-vs-D comparison (decision class):']
for c in cmp:
    lines.append(f"  {c['row']}: declared={c['declared']} E={c['E']} ({c['E_class']}) D={c['D']} agree={c['agree']}")
lines += ['',f"E/D AGREE {agree}/{out['E_vs_D_compared']} compared (roster {len(declared)})",'','LIMITS: '+'; '.join(out['limits'])]
open(EV/'c6-parent-run.log','w').write('\n'.join(lines)+'\n')
print('\n'.join(lines[-18:]))
