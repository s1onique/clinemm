{
  description = "ClineMM formal-verification toolchain (development-only, VTK-02). Provides a PINNED Dafny + Node.js + npm + Bun shell. It is NOT a runtime dependency of ClineMM and MUST NOT become a prerequisite for running the extension.";

  # PINNED nixpkgs input. This revision carries a Dafny 4.11.0 package
  # definition. Do not float it: the whole point of the flake is that a later
  # engineering ACT reopens the SAME verifier and the SAME solver build.
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/8c91a71d13451abc40eb9dae8910f972f979852f";

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "aarch64-darwin"
        "x86_64-darwin"
        "aarch64-linux"
        "x86_64-linux"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forAllSystems (
        pkgs:
        {
          default = pkgs.mkShell {
            packages = [
              pkgs.dafny
              pkgs.nodejs_22
              pkgs.z3
            ];

            shellHook = ''
              export VTK_DAFNY_VERSION="$(${pkgs.dafny}/bin/dafny --version)"
              export VTK_Z3_PATH="${pkgs.z3}/bin/z3"
              export VTK_Z3_VERSION="$(${pkgs.z3}/bin/z3 --version | head -1)"
              echo "clinemm formal-verification shell"
              echo "  dafny: ${pkgs.dafny}/bin/dafny ($VTK_DAFNY_VERSION)"
              echo "  z3   : $VTK_Z3_PATH ($VTK_Z3_VERSION)"
              echo "  node : $(command -v node) ($(node --version))"
              echo "  npm  : $(command -v npm) ($(npm --version))"
            '';
          };
        }
      );
    };
}
