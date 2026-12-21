#!/usr/bin/env python3
"""ACT-CLINEMM-CI-05-B-C1 — read-only native/platform inventory of a VSIX.

Reads archive member bytes without extracting to disk and without installing.
Classifies compiled native formats by magic bytes (ELF / Mach-O / PE) and
reports format + architecture. Stdlib only.
"""
from __future__ import annotations

import hashlib
import json
import struct
import sys
import zipfile
from pathlib import PurePosixPath

MACHO_CPU = {
    0x01000007: "x86_64",
    0x0100000C: "arm64",
    0x00000007: "x86",
    0x0000000C: "arm",
    0x0200000C: "arm64_32",
}
ELF_MACHINE = {0x3E: "x86_64", 0xB7: "aarch64", 0x03: "x86", 0x28: "arm"}
PE_MACHINE = {0x8664: "x64", 0x014C: "x86", 0xAA64: "arm64"}

NATIVE_EXT = {".node", ".so", ".dylib", ".dll", ".exe", ".a", ".o", ".bc"}
KERNEL_ASSET_EXT = {".js", ".json", ".txt", ".sha256", ".md", ".html", ".css", ".map"}


def classify(data: bytes) -> tuple[str, str]:
    """Return (format, arch) for compiled native magic, else ('', '')."""
    if len(data) >= 4 and data[:4] == b"\x7fELF":
        if len(data) >= 20:
            machine = struct.unpack_from("<H", data, 18)[0]
            return "ELF", ELF_MACHINE.get(machine, f"machine=0x{machine:x}")
        return "ELF", "unknown"
    if len(data) >= 4:
        magic = struct.unpack_from("<I", data, 0)[0]
        if magic in (0xFEEDFACF, 0xFEEDFACE):
            cpu = struct.unpack_from("<I", data, 4)[0]
            return "Mach-O", MACHO_CPU.get(cpu, f"cpu=0x{cpu:x}")
        if magic in (0xBEBAFECA, 0xCAFEBABE, 0xCFFAEDFE, 0xCEFAEDFE):
            # fat/universal Mach-O or big-endian variants
            cpu = struct.unpack_from(">I", data, 4)[0] if magic in (0xBEBAFECA, 0xCAFEBABE) else 0
            return "Mach-O-fat", MACHO_CPU.get(cpu, f"cpu=0x{cpu:x}")
    if len(data) >= 64 and data[:2] == b"MZ":
        pe = struct.unpack_from("<I", data, 0x3C)[0]
        if pe + 6 <= len(data) and data[pe : pe + 4] == b"PE\x00\x00":
            machine = struct.unpack_from("<H", data, pe + 4)[0]
            return "PE", PE_MACHINE.get(machine, f"machine=0x{machine:x}")
    return "", ""


def main(vsix_path: str) -> int:
    with zipfile.ZipFile(vsix_path) as zf:
        infos = zf.infolist()
        bad = zf.testzip()
        names = [i.filename for i in infos]
        print(f"VSIX: {vsix_path}")
        print(f"members: {len(infos)}  testzip: {bad}")
        print(f"duplicate names: {len(names) != len(set(names))}")
        native = []
        ext_hits = []
        prefixes = {}
        for info in infos:
            name = info.filename
            if name.endswith("/"):
                continue
            top = "/".join(PurePosixPath(name).parts[:2])
            prefixes[top] = prefixes.get(top, 0) + 1
            data = zf.read(name)
            fmt, arch = classify(data)
            suffix = PurePosixPath(name).suffix.lower()
            if fmt:
                native.append(
                    {
                        "member": name,
                        "format": fmt,
                        "arch": arch,
                        "bytes": len(data),
                        "sha256": hashlib.sha256(data).hexdigest(),
                    }
                )
            if suffix in NATIVE_EXT:
                ext_hits.append(
                    {
                        "member": name,
                        "suffix": suffix,
                        "bytes": len(data),
                        "format": fmt or "no-native-magic",
                        "arch": arch,
                    }
                )
        print("\n--- prefix counts (top 2 segments)")
        for key in sorted(prefixes):
            print(f"{key}: {prefixes[key]}")
        print("\n--- compiled native members (magic-classified)")
        for item in native:
            print(json.dumps(item, sort_keys=True))
        if not native:
            print("(none)")
        print("\n--- members with native-ish filename suffix")
        for item in ext_hits:
            print(json.dumps(item, sort_keys=True))
        if not ext_hits:
            print("(none)")
        print("\n--- package.json dependency surfaces")
        pkg = json.loads(zf.read("extension/package.json"))
        for key in (
            "dependencies",
            "optionalDependencies",
            "bundledDependencies",
            "devDependencies",
        ):
            value = pkg.get(key)
            print(f"{key}: {json.dumps(value, sort_keys=True) if value else 'absent'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1]))
