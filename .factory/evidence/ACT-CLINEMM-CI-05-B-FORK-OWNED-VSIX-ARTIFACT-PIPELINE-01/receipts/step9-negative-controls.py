import json, os, shutil, subprocess, sys, zipfile, hashlib
from pathlib import Path

REPO = Path('/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth')
WIT = Path('/tmp/ci05b-witness2-1797846000')
STAGING = Path('/tmp/ci05b-witness2-staging')
VSIX = 'clinemm-4.1.26-1c7e50fa0-universal.vsix'
MANIFEST = 'clinemm-4.1.26-1c7e50fa0-universal.manifest.json'
ENV = dict(os.environ)
ENV['PATH'] = '/tmp/ci05b-toolchain/bin:/tmp/ci05b-toolchain/bun-darwin-aarch64:/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin:' + ENV['PATH']

def run(args, cwd='/'):
    p = subprocess.run(args, cwd=cwd, env=ENV, capture_output=True, text=True)
    return p.returncode, (p.stdout or '') + (p.stderr or '')

def admit_args(ev='workflow_dispatch', repo='s1onique/clinemm', ref='refs/heads/main', declared='1c7e50fa0ca134d65df87fb1d269604996c004d6'):
    return ['python3', str(WIT / 'scripts/vsix_artifact.py'), 'admit', '--repo-root', str(WIT),
            '--event-name', ev, '--repository', repo, '--ref', ref, '--declared-sha', declared]

def verify_args(vsix, staging):
    return ['python3', str(WIT / 'scripts/vsix_artifact.py'), 'verify', '--repo-root', str(WIT), '--apps-vscode', str(WIT / 'apps/vscode'),
            '--vsix', str(vsix), '--staging-dir', str(staging),
            '--source-head', '1c7e50fa0ca134d65df87fb1d269604996c004d6', '--source-tree', '6c74868522552e3ba04aa113165d2c1ae6076ba4',
            '--event-name', 'workflow_dispatch', '--repository', 's1onique/clinemm', '--ref', 'refs/heads/main',
            '--declared-sha', '1c7e50fa0ca134d65df87fb1d269604996c004d6',
            '--workflow-file', '.github/workflows/ext-vscode-artifact.yml', '--workflow-name', 'ClineMM — Build VSIX artifact',
            '--run-id', 'LOCAL_SOURCE_WITNESS', '--run-attempt', 'LOCAL_SOURCE_WITNESS',
            '--runner-os', 'darwin', '--runner-arch', 'arm64', '--local-witness']

def fresh(name):
    d = Path('/tmp') / f'ci05b-neg2-{name}'
    if d.exists(): shutil.rmtree(d)
    d.mkdir(parents=True)
    return d

results = []
def record(label, rc, out):
    first = '\n'.join([l for l in out.splitlines() if 'HALT_' in l][:2]) or out.strip().splitlines()[-1]
    results.append((label, rc, first))
    print(f'=== {label}: exit={rc}')
    print(first)

def rezip(src, dst, mutate):
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, 'w', zipfile.ZIP_STORED) as zout:
        for info in zin.infolist():
            data = zin.read(info.filename)
            data = mutate(info.filename, data)
            if data is None:
                continue
            zout.writestr(info, data)

# N1 same-size byte flip in VSIX -> check digest failure
d = fresh('n1'); shutil.copytree(STAGING, d / 's'); v = d / 's' / VSIX
with open(v, 'r+b') as fh:
    fh.seek(1000); b = fh.read(1); fh.seek(1000); fh.write(bytes([b[0] ^ 0xFF]))
rc, out = run(['python3', str(WIT / 'scripts/vsix_artifact.py'), 'check', '--staging-dir', str(d / 's')])
record('N1 real-artifact byte flip -> check', rc, out)

# N2 tampered manifest sha256 -> check failure
d = fresh('n2'); shutil.copytree(STAGING, d / 's'); mp = d / 's' / MANIFEST
m = json.loads(mp.read_text()); good = m['artifact']['sha256']; m['artifact']['sha256'] = '0' * 64
mp.write_text(json.dumps(m, indent=2, sort_keys=True) + '\n')
rc, out = run(['python3', str(WIT / 'scripts/vsix_artifact.py'), 'check', '--staging-dir', str(d / 's')])
record('N2 tampered manifest sha256 -> check', rc, out)

# N3 VSIX absent from staging -> check failure
d = fresh('n3'); shutil.copytree(STAGING, d / 's'); (d / 's' / VSIX).unlink()
rc, out = run(['python3', str(WIT / 'scripts/vsix_artifact.py'), 'check', '--staging-dir', str(d / 's')])
record('N3 missing package -> check', rc, out)

# N4 tampered SHA256SUMS -> check failure
d = fresh('n4'); shutil.copytree(STAGING, d / 's'); sp = d / 's' / 'SHA256SUMS'
lines = sp.read_text().splitlines()
lines[0] = 'f' * 64 + lines[0][64:]
sp.write_text('\n'.join(lines) + '\n')
rc, out = run(['python3', str(WIT / 'scripts/vsix_artifact.py'), 'check', '--staging-dir', str(d / 's')])
record('N4 tampered SHA256SUMS -> check', rc, out)

# N5 pre-existing output -> package refusal
d = fresh('n5'); (d / VSIX).write_bytes(b'preexisting')
rc, out = run(['python3', str(WIT / 'scripts/vsix_artifact.py'), 'package', '--apps-vscode', str(WIT / 'apps/vscode'), '--out', str(d / VSIX)])
record('N5 pre-existing package output -> package', rc, out)

# N6 wrong fork identity inside VSIX -> verify refusal
d = fresh('n6')
def mut_id(name, data):
    if name == 'extension.vsixmanifest':
        return data.replace(b's1onique', b'saoudrizwan')
    return data
rezip(STAGING / VSIX, d / VSIX, mut_id)
rc, out = run(verify_args(d / VSIX, d))
left = sorted(p.name for p in d.iterdir())
record('N6 wrong fork identity in VSIX -> verify', rc, out + f'\nstaging-after-failure={left}')

# N7 missing required payload member -> verify refusal
d = fresh('n7')
def mut_drop(name, data):
    return None if name == 'extension/bin/parser-helper/SHA256SUMS.txt' else data
rezip(STAGING / VSIX, d / VSIX, mut_drop)
rc, out = run(verify_args(d / VSIX, d))
record('N7 missing required payload member -> verify', rc, out)

# N8 altered embedded build identity (sourceHead) -> verify refusal
d = fresh('n8')
def mut_prov(name, data):
    if name == 'extension/build-provenance.json':
        return data.replace(b'1c7e50fa0ca134d65df87fb1d269604996c004d6', b'0f3c1eab5deadbeef00000000000000000000000')
    return data
rezip(STAGING / VSIX, d / VSIX, mut_prov)
rc, out = run(verify_args(d / VSIX, d))
record('N8 altered embedded build identity -> verify', rc, out)

# N9 stale staging (manifest already present) -> verify refusal
d = fresh('n9'); shutil.copytree(STAGING, d / 's')
rc, out = run(verify_args(d / 's' / VSIX, d / 's'))
record('N9 stale/preexisting staging -> verify', rc, out)

# N10 admit guards
rc, out = run(admit_args(ev='push'))
record('N10a non-dispatch event -> admit', rc, out)
rc, out = run(admit_args(ref='refs/heads/feature'))
record('N10b non-admitted ref -> admit', rc, out)
rc, out = run(admit_args(repo='saoudrizwan/claude-dev'))
record('N10c wrong repository -> admit', rc, out)
rc, out = run(admit_args(declared='0' * 40))
record('N10d selected-SHA mismatch -> admit', rc, out)

print('\n=== SUMMARY')
for label, rc, first in results:
    print(f'{label}: exit={rc} :: {first}')
