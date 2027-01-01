# C10 W1 (ENV) — locked dependency readiness: ALREADY_RESTORED

Status: PARTIAL ACT EVIDENCE for item `c10-env-locked-deps`.
Classification: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. No LIVE claim.

## 1. Verdict

**ALREADY_RESTORED.** No `npm ci` was run, no package was installed, no lock or
manifest byte was modified, and no dependency restoration was necessary. The
narrow restoration authority in the ACT was therefore **not exercised**.

## 2. Pinned-shell toolchain identity (observed, real invocation)

Invocation (actual, from the repository root):

```
XDG_CACHE_HOME=/tmp/c10-xdg-cache nix develop --offline --no-write-lock-file \
  path:./tools/formal-verification --command bash -c 'dafny --version; z3 --version; node --version; npm --version'
```

Observed shell preamble and per-tool output, each exit 0:

```
clinemm formal-verification shell
  dafny: /nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny (4.11.0)
  z3   : /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3 (Z3 version 4.16.0 - 64 bit)
  node : /nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node (v22.22.3)
  npm  : /nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/npm (10.9.8)
4.11.0            (dafny_exit=0)
Z3 version 4.16.0 - 64 bit   (z3_exit=0)
v22.22.3          (node_exit=0)
10.9.8            (npm_exit=0)
```

Matches the pinned expectation exactly: Dafny 4.11.0, Z3 4.16.0, Node v22.22.3.

A fresh writable `XDG_CACHE_HOME` **is required**: the default user Nix fetcher
cache (`~/.cache/nix/fetcher-cache-v4.sqlite`) is read-only in this host, and
the first attempt failed with `attempt to write a readonly database`. That is a
host cache-path condition only, not a lock, dependency or authority change; the
approved fresh path resolved the pinned shell offline.

Repo-pinned Bun observed: `/Volumes/UserData/Users/chistyakov/.bun/bin/bun`
→ `1.4.4` (matches the repository toolchain).

## 3. Installed locked dependency identity (observed under the pinned Node)

Ownership/type of the dependency directory: `lstatSync(...).isSymbolicLink()`
= `false`, `.isDirectory()` = `true`, realpath =
`…/tools/formal-verification/node_modules`, 65 top-level entries. The directory
is gitignored (no tracked entry under it; `git status --porcelain --
tools/formal-verification` is empty).

| Locked package | Locked version | Resolution evidence (actual) | Byte identity (sha256) |
| --- | --- | --- | --- |
| `bignumber.js` | 9.3.1 | `require.resolve('bignumber.js')` → `…/node_modules/bignumber.js/bignumber.js`, `require('./node_modules/bignumber.js/package.json').version` = `9.3.1`, exit 0 | `package.json` `192208575108629a3272453526258511a5911a8127ab955371fb1f25ac79e99d`; `bignumber.js` `08ff132ba18de1678e18a9f68bcad39cc970c94f7d219850468b2a7510cff0ce` |
| `lemmascript` | 0.6.21 | **CLI-only package**: `"type":"module"`, no `main`/`exports`, `bin.lsc = tools/dist/lsc.js`. `require.resolve('lemmascript')` therefore fails with `MODULE_NOT_FOUND` — this is the package's real shape, not a missing install. Real resolution evidence is the bin entry: it exists (31922 bytes), is executable, and **runs** under the pinned node (it answered an unknown-flag diagnostic from its own flag parser) | `package.json` `3197527fd5c8c5a5c58259c1024e1f003ff02393a9d93a2822fe59d5aac6534d`; `tools/dist/lsc.js` `e74ac575773fdc3bf3df558ceba38acf35d35127808b05e87ded020dc5266542` |

Honest classification: `lemmascript` is **not** a require-able library in its
locked shape, so a `require.resolve` predicate cannot and must not be reported
as satisfied for it. Its installed version and its loadable entry point are
what is actually established.

## 4. Real out-of-repo scratch Dafny-harness build + raw Node execution probe

Not a hand-crafted JS success: the probe is the **frozen C9 trusted invocation
route** (`runC9QualifyingInvocation` in the frozen
`opd02c9.trusted-invocation.ts`), driven through the frozen
`opd02c9.drift-controls.ts` entry point, under the pinned shell:

```
XDG_CACHE_HOME=/tmp/c10-xdg-cache \
NODE_PATH=<repo>/tools/formal-verification/node_modules \
nix develop --offline --no-write-lock-file path:./tools/formal-verification \
  --command /Volumes/UserData/Users/chistyakov/.bun/bin/bun \
  tools/formal-verification/verification/opd02c9.drift-controls.ts
```

Observed real steps (both invocations in that run agree):

```
c9_closure_files=26 frozen_closure_files=23
step=dafny-version          exit=0 stdout_bytes=7    stdout_sha=14545984ebf1 stderr_bytes=0
step=node-version           exit=0 stdout_bytes=9    stdout_sha=28d5d468fcfe stderr_bytes=0
step=build-transport-oracle exit=0 stdout_bytes=59   stdout_sha=8ce85ec7ed89 stderr_bytes=0
step=run-transport-oracle   exit=0 stdout_bytes=2149 stdout_sha=9cd5d3cb654c stderr_bytes=0
```

* `dafny build --target:js -o <out-of-repo scratch>/c9transport
  tools/formal-verification/verification/opd02c6.transport.harness.dfy`
  succeeded in a fresh `mkdtemp` scratch directory outside the repository.
* The compiled artifact was really produced and really read:
  `c9transport.js`, sha256 prefix `774c7ed461e4`, and the transformed driver
  `c9driver.js` sha256 prefix `553f693b2312`, 137213 bytes.
* The transformed driver was really executed by the pinned Node
  (`node <scratch>/c9driver.js`) → exit 0, **2149** raw stdout bytes with
  identity `9cd5d3cb654c…`. That is the real executable oracle emission, i.e.
  the executable-readiness witness this item requires; the earlier C9
  `C9_TRANSPORT_BUILD_EXIT:3` (`bignumber.js` missing) is **not** reproduced.

## 5. Custody and honest limitation of this receipt

* No tracked delta: `git status --porcelain -- tools/formal-verification` is
  empty; the manifest/lock byte identities are unchanged from the W0 record
  (`flake.nix 45dc9b93…`, `flake.lock 28f6276b…`, `package.json bc4941ed…`,
  `package-lock.json 2cff0877…`, `qualify.sh 1a812c34…`).
* The same run's **comparison** stage refused with
  `c9_dispatch=REFUSED:REFUSED_PRE_COLLECTION` / `C9_REFUSAL
  DIRTY_CLOSURE_REFUSED` (`c9_compare_dispatches=0`,
  `c9_compared_rows=0`, `c9_compared_fields=0`). This refusal originates in
  `observeSubject()` (`opd02c7.trusted-invocation.ts`, `git status
  --porcelain` non-empty) and is caused by the **pre-existing foreign
  untracked evidence directory**
  `.factory/evidence/ACT-CLINEMM-CTX-01-C8-EMPTY-DIAGNOSTIC-ARTIFACT-AND-NATIVE-CURRENT-CLOSURE-01/`
  recorded at W0, which C10 must leave untouched. It is **not** a dependency,
  resolution or toolchain failure and it does not belong to this item; it is
  the DRIFT lane's subject-custody condition.
* Consequently this ENV receipt claims dependency readiness and real
  executable readiness only. It does **not** claim a complete raw comparison,
  a full-receipt GREEN, or any semantic qualification.
