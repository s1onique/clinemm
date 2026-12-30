import subprocess, json, hashlib, pathlib, datetime, os
ROOT = pathlib.Path('/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm')
EV = ROOT/'.factory/evidence/ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01'
def git(*a): return subprocess.check_output(['git',*a],cwd=ROOT,text=True).strip()
head=git('rev-parse','HEAD'); tree=git('rev-parse','HEAD^{tree}')
roster=json.load(open(EV/'w5-pinned-roster.json'))
def roster_now():
    return {r['path']: hashlib.sha256(pathlib.Path(ROOT/r['path']).read_bytes()).hexdigest() for r in roster['roster']}
before=roster_now()
RUN=datetime.datetime.utcnow().isoformat()+'Z'
bun_env=dict(os.environ); bun_env['PATH']=os.path.expanduser('~/.bun/bin')+':'+bun_env.get('PATH','')
arms={
 'D': (['dafny','run','--target:py','alm03.total-learn-decision.oracle.dfy'], ROOT/'tools/formal-verification/verification', dict(os.environ)),
 'E': (['bun','run',str(EV/'w5-e-runner.ts')], ROOT/'apps/vscode', bun_env),
 'R': (['bunx','vitest','run','src/sdk/__tests__/alm03c3.w2b.receiving-gate.test.ts'], ROOT/'apps/vscode', bun_env),
}
captured={}
for name,(argv,cwd,env) in arms.items():
    p=subprocess.run(argv,cwd=cwd,env=env,capture_output=True,text=True,timeout=1200)
    captured[name]={'argv':argv,'cwd':str(cwd),'exit':p.returncode,'stdoutSha256':hashlib.sha256(p.stdout.encode()).hexdigest(),'stdout':p.stdout,'stderrTail':p.stderr[-400:]}
after=roster_now()
# parse admitted stdout
drows={}
for l in captured['D']['stdout'].splitlines():
    p=l.split('\t')
    if len(p)>=2 and p[1] in ('Execute','Refuse','Reformulate','Ordinary'): drow=p[0]; drows[drow]=p[1]
erows={}
for l in captured['E']['stdout'].splitlines():
    p=l.split('\t')
    if len(p)>=4 and p[1]=='directive' and p[2]=='elm_directive': erows[p[0]]=p[3]
trows=None
for l in captured['R']['stdout'].splitlines():
    if 'ALM03C3_W5_T_ARM ' in l: trows=json.loads(l.split('ALM03C3_W5_T_ARM ',1)[1])
cls={'execute':'Execute','refuse':'Refuse','reformulate':'Reformulate','ordinary':'Ordinary'}
cmp=[]
for k in sorted(erows):
    d=drows.get(k); e=cls.get(erows[k])
    cmp.append({'row':k,'E':erows[k],'D':d,'agree': (d==e)})
agree=sum(1 for c in cmp if c['agree'])
out={'act':'ACT-CLINEMM-ALM-03-C3','kind':'w5_parent_owned_pinned_run','runAt':RUN,'pinnedHead':head,'pinnedTree':tree,
 'rosterUnchangedBeforeAfter': before==after, 'rosterBefore':before,'rosterAfter':after,
 'arms':{k:{kk:vv for kk,vv in v.items() if kk!='stdout'} for k,v in captured.items()},
 'D_rows':len(drows),'E_rows':len(erows),'R_tarm_rows':len(trows) if trows else 0,
 'E_vs_D':cmp,'E_vs_D_agree':agree,'E_vs_D_compared':len(cmp),
 'admitted_stdout_only':True,
 'limits':['D arm is the freshly compiled Dafny oracle over the same declared pre-effect vectors; E arm is the compiled Elm via the normal production adapter; R arm is the real receiving-gate witness (real production seam, inert fixture).','R is not a model-importing oracle: its expectation is the declared roster, not any oracle value.','Fixture starts are not OS starts; nothing here is LIVE.','No independent V evaluator beyond the E/D comparison and the roster predicate was built in this run.']}
json.dump(out,open(EV/'w5-parent-run.json','w'),indent=2)
lines=['ACT-CLINEMM-ALM-03-C3 W5 PARENT-OWNED PINNED RUN','runAt '+RUN,'pinnedHead '+head,'pinnedTree '+tree,
 'rosterUnchangedBeforeAfter '+str(before==after),'']
for k,v in captured.items():
    lines.append(f"ARM {k}: exit={v['exit']} stdoutSha256={v['stdoutSha256'][:16]} argv={' '.join(v['argv'])}")
lines += ['',f"D rows parsed from admitted stdout: {len(drows)}",f"E rows parsed from admitted stdout: {len(erows)}",f"R T-arm rows parsed from admitted stdout: {out['R_tarm_rows']}",'',
 'E-vs-D comparison (decision class):']
for c in cmp: lines.append(f"  {c['row']}: E={c['E']} D={c['D']} agree={c['agree']}")
lines += ['',f"E/D AGREE {agree}/{len(cmp)}",'','LIMITS: '+ '; '.join(out['limits'])]
open(EV/'w5-parent-run.log','w').write('\n'.join(lines)+'\n')
print('\n'.join(lines[-14:]))
