import pathlib, hashlib, subprocess, os
ROOT = pathlib.Path('/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm')
COORD = ROOT / 'apps/vscode/src/sdk/sdk-interaction-coordinator.ts'
TEST = 'src/sdk/__tests__/alm03c4.w1.transitions.test.ts'
orig = COORD.read_bytes(); sha0 = hashlib.sha256(orig).hexdigest()
text = orig.decode()

# Ablation: neutralize the C4 guards.
# 1. A1: activation settlement becomes a no-op.
text = text.replace('\t\treturn this.denyPendingToolApproval("learn_selected_pending_superseded")\n\t}',
                   '\t\treturn false\n\t}', 1)
# 2. A2/A3: entry capture always "off" (so entry-selected does not refuse stale)
text = text.replace('\t\tconst learnSelectionAtEntry = readLearnPublicationSelectionFact(this.options.isLearnSelected)',
                    '\t\tconst learnSelectionAtEntry: "selected" | "off" | "unknown" = "off"', 1)
# 3. A2: post-await guard neutralized
text = text.replace('\t\tconst afterAwaitRefusalReason = learnSelectionRefusalReason(learnSelectionAtEntry, learnSelectionAfterAwait)',
                    '\t\tconst afterAwaitRefusalReason: string | undefined = undefined', 1)

COORD.write_bytes(text.encode())
env = dict(os.environ)
env['PATH'] = str(pathlib.Path.home() / '.bun/bin') + ':/opt/homebrew/bin:' + env.get('PATH', '')
proc = subprocess.run(['bunx', 'vitest', 'run', '--config', 'vitest.config.ts', TEST],
                      cwd=str(ROOT / 'apps/vscode'), capture_output=True, text=True, env=env, timeout=600)
out = (proc.stdout or '') + (proc.stderr or '')
print('\n'.join([l for l in out.splitlines() if ('A1' in l or 'A2' in l or 'A3' in l or 'A4' in l or 'A5' in l or 'Tests' in l or 'Test Files' in l or '✓' in l or '×' in l or 'FAIL' in l)][:40]))
print('ABLATED_RC', proc.returncode)

# restore byte-identical
COORD.write_bytes(orig)
print('RESTORE_IDENTICAL', hashlib.sha256(COORD.read_bytes()).hexdigest() == sha0, sha0)
