import re, sys
from pathlib import Path
import yaml

class NoBoolLoader(yaml.SafeLoader):
    pass

# keep the string 'on' from resolving to the boolean True
NoBoolLoader.yaml_implicit_resolvers = {
    key: [(tag, rx) for tag, rx in value if tag != 'tag:yaml.org,2002:bool']
    for key, value in yaml.SafeLoader.yaml_implicit_resolvers.items()
}

p = Path('.github/workflows/ext-vscode-artifact.yml')
raw = p.read_text(encoding='utf-8')
doc = yaml.load(raw, Loader=NoBoolLoader)
problems = []

def check(cond, msg):
    if cond:
        print('OK  ', msg)
    else:
        problems.append(msg)
        print('FAIL', msg)

check(list(doc.keys())[0] == 'name', 'top-level key order starts with name')
events = doc.get('on')
check(isinstance(events, dict) and set(events.keys()) == {'workflow_dispatch'}, f"trigger set is exactly workflow_dispatch: {sorted(events.keys()) if isinstance(events, dict) else events}")
check(events.get('workflow_dispatch') in (None, {}), 'workflow_dispatch declares no inputs')
check(not isinstance(events.get('workflow_dispatch'), dict) or not events['workflow_dispatch'], 'no workflow_dispatch inputs block')
perms = doc.get('permissions')
check(perms == {'contents': 'read'}, f'permissions minimal: {perms}')
jobs = doc.get('jobs') or {}
check(list(jobs.keys()) == ['package-vsix'], f"single job: {list(jobs.keys())}")
job = jobs['package-vsix']
check(job.get('runs-on') == 'ubuntu-latest', f"runner: {job.get('runs-on')}")
check(job.get('timeout-minutes') == 90, 'bounded timeout 90m')
steps = job.get('steps') or []
for s in steps:
    for bad in ('continue-on-error',):
        check(bad not in s, f"step '{s.get('name')}' has no {bad}")
uses = [s.get('uses') for s in steps if s.get('uses')]
print('uses:', uses)
check(all(re.match(r'^[a-z0-9-]+/[a-z0-9-]+@', u) for u in uses), 'all uses are pinned to an owner/repo@ref')
check(any(u.startswith('actions/checkout@') for u in uses), 'checkout present')
check(any(u.startswith('actions/upload-artifact@v4') for u in uses), 'upload-artifact@v4 present')
check(not any('publish' in u or 'release' in u or 'marketplace' in u for u in uses), 'no publish/release action')
text = raw
check('secrets.' not in text, 'no secrets.* reference')
check('always()' not in text and 'failure()' not in text, 'no always()/failure() conditionals')
check('pull_request' not in text and 'schedule' not in text and 'workflow_call' not in text and 'workflow_run' not in text, 'no other trigger keywords')
check('github.event.inputs' not in text and 'inputs.' not in text, 'no arbitrary inputs consumed')
co = [s for s in steps if (s.get('uses') or '').startswith('actions/checkout@')][0]
check(co.get('with', {}).get('ref') == '${{ github.sha }}', 'checkout pinned to github.sha')
pc = co.get('with', {}).get('persist-credentials')
print('persist-credentials raw:', repr(pc))
check(pc is False or str(pc).lower() == 'false', 'checkout persist-credentials false')
check('persist-credentials: false' in raw, 'checkout persist-credentials literally false')
up = [s for s in steps if (s.get('uses') or '').startswith('actions/upload-artifact@')][0]
w = up.get('with', {})
check(w.get('if-no-files-found') == 'error', 'upload if-no-files-found: error')
check(w.get('retention-days') == 14, 'retention-days 14')
check('vsix' in w.get('name', '') and 'run' in w.get('name', '') and 'attempt' in w.get('name', ''), f"artifact name unique: {w.get('name')}")
path_lines = [l.strip() for l in (w.get('path') or '').splitlines() if l.strip()]
check(path_lines == ['${{ steps.verify.outputs.artifact_path }}', '${{ steps.verify.outputs.manifest_path }}', '${{ steps.verify.outputs.checksum_path }}'], f'upload path exact verified outputs: {path_lines}')
check(raw.count('${{') == raw.count('}}'), 'balanced ${{ }} expression braces')
print()
if problems:
    print('PROBLEMS:', len(problems))
    sys.exit(1)
print('WORKFLOW_STRUCTURAL_VALIDATION=OK')
