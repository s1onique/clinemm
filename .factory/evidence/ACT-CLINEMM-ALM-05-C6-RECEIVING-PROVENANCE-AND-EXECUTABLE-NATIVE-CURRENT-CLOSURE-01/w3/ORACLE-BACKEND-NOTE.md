# C6 executable-oracle artifact disposition (curated by ACT-CLINEMM-ALM-05-C7 W0c)

`w3/oracle-rows.txt` is **NOT** a successful D-oracle output.

Its actual content is the **FAILED C# executable-oracle backend attempt**:

- `Dafny program verifier did not attempt verification`
- `Failed to compile C# source code using 'dotnet build …oracle.csproj -o …'`
- `System.UnauthorizedAccessException: Access to the path
  '/Volumes/UserData/Users/chistyakov/.dotnet/8.0.424.toolpath.sentinel' is denied.`

It contains **zero Q rows**. The sentinel write is an outside-workspace dotnet
first-run path, so this backend cannot be completed from the authorized sandbox.

The C6 terminal report states that a **Python-target** executable oracle run
exited 0 and emitted the 13 named D rows, but that **successful stdout was never
persisted**: it is absent from this evidence tree. Per the C7 contract, a failed
log must never be hashed and presented as durable D evidence, and C5 rows must
not be transplanted.

**Disposition (honest):** C6 durable D (executable oracle) evidence is
**MISSING**. This file is retained unmodified as the historical failure record
(its bytes are the same as recorded in `SHA256SUMS` at the C6 enumeration).
C7 re-runs the executable oracle independently under the C7 evidence root with
the actual successful stdout, real exit code and source hashes captured.

The generated `w3/oracle-build/` tree (copied model, generated C#/Python sources,
build output, `__pycache__`) is **deliberately excluded** from the committed
evidence; it is build output, not evidence.
