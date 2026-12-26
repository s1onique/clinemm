#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C3-C2 W5 -- extension-typecheck on the committed subject.
set -u
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/apps/vscode || exit 1
export PATH=/Volumes/UserData/Users/chistyakov/.bun/bin:/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin:$PATH
bunx tsc --noEmit -p tsconfig.json
code=$?
echo "TYPECHECK_EXIT=$code"
exit $code
