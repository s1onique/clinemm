# C10 W4 (NATIVE-ENV) — canonical pinned-environment preflight resolves

Status: PARTIAL ACT EVIDENCE for item `c10-native-env`.
Classification: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM environment observation.

## 1. Canonical probe command and observed tool identities

`preflightPinnedEnvironment` (incumbent, `tools/formal-verification/status/selective-requalify.ts:3277`)
spawns exactly:

```
nix develop --offline --no-write-lock-file path:./tools/formal-verification \
  --command bash -c 'dafny --version; z3 --version; node --version; "<running bun>" --version'
```

Executed with the ACTUAL absolute running bun and a fresh writable
`XDG_CACHE_HOME` (the default `~/.cache/nix` fetcher cache is read-only on this
host):

```
XDG_CACHE_HOME=/tmp/c10-xdg-cache nix develop --offline --no-write-lock-file \
  path:./tools/formal-verification --command bash -c \
  'dafny --version; z3 --version; node --version; "/Volumes/UserData/Users/chistyakov/.bun/bin/bun" --version'
```

Observed stdout (shell exit 0):

```
4.11.0
Z3 version 4.16.0 - 64 bit
v22.22.3
1.4.4
```

with the pinned devShell banner resolving the same identities from the store:
Dafny `/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny`,
Z3 `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3`,
Node `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node`.

## 2. Incumbent function result (actual, unmodified incumbused code)

```
XDG_CACHE_HOME=/tmp/c10-xdg-cache bun -e \
  "import {preflightPinnedEnvironment} from './tools/formal-verification/status/selective-requalify.ts';
   console.log(JSON.stringify(preflightPinnedEnvironment(process.cwd()),null,1))"
```

Observed result:

```json
{
 "ok": true,
 "selectedEnvironment": "pinned-nix-flake:tools/formal-verification/flake.lock",
 "reasons": []
}
```

* The earlier C9-reported refusal `PINNED_ENVIRONMENT_NOT_RESOLVED` is **not**
  reproduced: no qualification-only correction to the incumbent preflight code
  was needed, and none was made. No pin, offline flag or authority policy was
  weakened.
* The preflight needed **no** npm dependency: it never touches the JS package
  graph (its only prerequisites are the offline flake and the absolute host bun).
  This confirms the ACT's separation of the native-environment preflight from
  the executable/JS lane.
* The bun identity is probed by the incumbent from the running executable's
  absolute path (`process.execPath`) rather than from the devShell PATH — which
  is why the shell resolves even though the flake does not provide bun.

## 3. Scope honesty

This settles the pinned-environment preflight only. It does not establish a
native scoped PASS, does not assert A02/AFV admission, and does not assert
CURRENT. Those require the integrated lane with its real evidence.
