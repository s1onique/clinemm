#!/bin/bash
# ACT-CLINEMM-ALM-05-C5 (W1c) — independent causal ablations for the two
# separately discriminated Q15 seams. Each ablation temporarily removes ONE
# production edit, observes that its OWN witness fails, then restores the file
# byte-identically from the committed subject (git checkout) and re-observes
# GREEN. Nothing here is a permanent mutation.
set -u
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
cd "$REPO" || exit 1
export PATH="/opt/homebrew/bin:$HOME/.bun/bin:$PATH"
TR=apps/vscode/src/sdk/message-translator.ts
CR=apps/vscode/webview-ui/src/components/chat/ChatRow.tsx

echo "== BASELINE (committed, repaired) hashes =="
shasum -a 256 "$TR" "$CR"

echo
echo "== ABLATION 1: remove the translator command-branch projection =="
node -e '
const fs=require("fs");const p="apps/vscode/src/sdk/message-translator.ts";
let s=fs.readFileSync(p,"utf8");
const anchor="if (toolName === \"run_commands\" || toolName === \"execute_command\") {";
const i=s.indexOf(anchor);
if(i<0)throw new Error("anchor not found");
const tail=s.slice(i);
const needle="\t\t\t\t\t\t\t...(trustedPolicyRefused ? { policyRefused: true } : {}),\n";
const j=tail.indexOf(needle);
if(j<0)throw new Error("projection not found after anchor");
fs.writeFileSync(p, s.slice(0,i)+tail.slice(0,j)+tail.slice(j+needle.length));
console.log("ABLATION1_APPLIED");
'
(cd apps/vscode && "$REPO/node_modules/.bin/vitest" run --config vitest.config.ts src/sdk/__tests__/alm05c5.command-refusal-presentation.test.ts 2>&1 | tail -22)
git checkout -- "$TR"
echo "-- RESTORED translator hash --"
shasum -a 256 "$TR"

echo
echo "== ABLATION 2: remove the renderer command-branch consumer =="
node -e '
const fs=require("fs");const p="apps/vscode/webview-ui/src/components/chat/ChatRow.tsx";
let s=fs.readFileSync(p,"utf8");
const needle="\t\t\tif (!policyRefusedLabel) {\n\t\t\t\treturn commandRow\n\t\t\t}\n";
if(s.indexOf(needle)<0)throw new Error("consumer not found");
fs.writeFileSync(p, s.replace(needle,"\t\t\treturn commandRow\n"));
console.log("ABLATION2_APPLIED");
'
(cd apps/vscode/webview-ui && "$REPO/node_modules/.bin/vitest" run src/components/chat/__tests__/alm05c5.command-row-policy-refusal.test.tsx 2>&1 | tail -22)
git checkout -- "$CR"
echo "-- RESTORED renderer hash --"
shasum -a 256 "$CR"

echo
echo "== GREEN AFTER BYTE-IDENTICAL RESTORE =="
(cd apps/vscode && "$REPO/node_modules/.bin/vitest" run --config vitest.config.ts src/sdk/__tests__/alm05c5.command-refusal-presentation.test.ts 2>&1 | tail -7)
(cd apps/vscode/webview-ui && "$REPO/node_modules/.bin/vitest" run src/components/chat/__tests__/alm05c5.command-row-policy-refusal.test.tsx 2>&1 | tail -7)
echo "-- tracked status after ablations --"
git status --short
