#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 (W7D) — source-bound provisioning
# of the qualified Leamas executable for a CI runner.
#
# PURPOSE
#   The Factory Work Ledger's enforcement surfaces (the safe bootstrap, the
#   native ledger validation, the generated-projection drift gate) all
#   require the qualified `leamas` executable. A locally installed binary is
#   NOT evidence that a CI runner has one: the installed binary is a
#   platform-specific Mach-O executable and cannot run on the linux/amd64
#   runner image at all.
#
#   This script provisions the executable from its SOURCE, at a PINNED
#   commit, and verifies the resulting artifact. It never downloads an
#   unpinned "latest" binary.
#
# PINNING
#   The commit is pinned in `factory/scripts/fwl/leamas-provision.lock`.
#   That lock file is the single source of truth for:
#     - the upstream repository URL,
#     - the exact commit to build,
#     - the expected `leamas --version` source-commit identity.
#
#   The built binary's OWN `--version` output must report the pinned commit.
#   A binary that reports a different commit is REJECTED.
#
# BUILD
#   The upstream repository's own release build is used, with an explicit
#   strict SemVer VERSION and an explicit GOOS/GOARCH, so the artifact is
#   reproducible from the pinned source and its stamp is self-describing.
#
# Usage:
#   factory/scripts/fwl/provision-leamas.sh [--install-dir <dir>]
#
# Environment:
#   LEAMAS_PROVISION_OFFLINE=1   Build only if a source checkout is already
#                                 present under $LEAMAS_SOURCE_DIR; never
#                                 touch the network. Used to qualify the
#                                 build contract without network access.
#
# Exit codes:
#   0  the qualified executable was provisioned and verified
#   1  the provisioning or verification failed
#   2  environment failure (no git, no go, no lock file)
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
LOCK_FILE="${REPO_ROOT}/factory/scripts/fwl/leamas-provision.lock"

INSTALL_DIR=""
while [ "$#" -gt 0 ]; do
	case "$1" in
	--install-dir)
		INSTALL_DIR="${2:-}"
		shift 2
		;;
	*)
		echo "unknown argument: $1" >&2
		exit 2
		;;
	esac
done

fail() {
	echo "ERROR: $*" >&2
	exit 1
}

# --- Read the pin -----------------------------------------------------------
if [ ! -f "$LOCK_FILE" ]; then
	echo "ERROR: the provisioning lock file is missing: ${LOCK_FILE}" >&2
	exit 2
fi

# shellcheck disable=SC1090
. "$LOCK_FILE"

: "${LEAMAS_REPO_URL:?LEAMAS_REPO_URL is not set in ${LOCK_FILE}}"
: "${LEAMAS_SOURCE_COMMIT:?LEAMAS_SOURCE_COMMIT is not set in ${LOCK_FILE}}"
: "${LEAMAS_VERSION:?LEAMAS_VERSION is not set in ${LOCK_FILE}}"
: "${LEAMAS_EXPECTED_COMMIT:?LEAMAS_EXPECTED_COMMIT is not set in ${LOCK_FILE}}"

if [ -z "$INSTALL_DIR" ]; then
	INSTALL_DIR="${REPO_ROOT}/.leamas/tooling/bin"
fi
mkdir -p "$INSTALL_DIR"
TARGET="${INSTALL_DIR}/leamas"

echo "leamas provisioning"
echo "  repository   : ${LEAMAS_REPO_URL}"
echo "  pinned commit: ${LEAMAS_SOURCE_COMMIT}"
echo "  version      : ${LEAMAS_VERSION}"
echo "  target       : ${TARGET}"
echo

# --- Acquire the pinned source ----------------------------------------------
SOURCE_DIR="${LEAMAS_SOURCE_DIR:-$(mktemp -d "${TMPDIR:-/tmp}/leamas-src.XXXXXX")}"
CLEANUP_SOURCE=0
if [ -z "${LEAMAS_SOURCE_DIR:-}" ]; then
	CLEANUP_SOURCE=1
fi
cleanup() {
	if [ "$CLEANUP_SOURCE" -eq 1 ] && [ -n "${SOURCE_DIR:-}" ]; then
		rm -rf "$SOURCE_DIR"
	fi
}
trap cleanup EXIT

if [ ! -d "${SOURCE_DIR}/.git" ]; then
	if [ "${LEAMAS_PROVISION_OFFLINE:-0}" = "1" ]; then
		fail "LEAMAS_PROVISION_OFFLINE=1 but no source checkout is present at ${SOURCE_DIR}."
	fi
	if ! command -v git >/dev/null 2>&1; then
		echo "ERROR: 'git' is not on PATH." >&2
		exit 2
	fi
	echo "cloning ${LEAMAS_REPO_URL} ..."
	git clone --quiet "${LEAMAS_REPO_URL}" "$SOURCE_DIR"
fi

if ! git -C "$SOURCE_DIR" cat-file -e "${LEAMAS_SOURCE_COMMIT}^{commit}" 2>/dev/null; then
	fail "the pinned commit ${LEAMAS_SOURCE_COMMIT} is not present in ${SOURCE_DIR}."
fi

git -C "$SOURCE_DIR" checkout --quiet --detach "${LEAMAS_SOURCE_COMMIT}"

RESOLVED_COMMIT="$(git -C "$SOURCE_DIR" rev-parse HEAD)"
if [ "$RESOLVED_COMMIT" != "$LEAMAS_SOURCE_COMMIT" ]; then
	fail "the checked-out commit (${RESOLVED_COMMIT}) does not match the pinned commit (${LEAMAS_SOURCE_COMMIT})."
fi
echo "  checked out  : ${RESOLVED_COMMIT}"

# --- Build the artifact for the runner platform -----------------------------
if ! command -v go >/dev/null 2>&1; then
	echo "ERROR: 'go' is not on PATH — the Go toolchain is required to build the pinned source." >&2
	exit 2
fi

BUILD_OS="${LEAMAS_BUILD_OS:-$(go env GOOS)}"
BUILD_ARCH="${LEAMAS_BUILD_ARCH:-$(go env GOARCH)}"
echo "  build target : ${BUILD_OS}/${BUILD_ARCH}"

(
	cd "$SOURCE_DIR"
	GOOS="$BUILD_OS" GOARCH="$BUILD_ARCH" CGO_ENABLED=0 \
		go build -trimpath \
		-ldflags "-X 'github.com/s1onique/leamas/internal/version.Version=${LEAMAS_VERSION}'" \
		-o "$TARGET" ./cmd/leamas
)

chmod +x "$TARGET"

# --- Verify the artifact ----------------------------------------------------
if [ ! -x "$TARGET" ]; then
	fail "the provisioned executable is missing or not executable: ${TARGET}"
fi

VERSION_OUTPUT="$("$TARGET" --version 2>&1 || true)"
echo "  version output:"
echo "$VERSION_OUTPUT" | sed 's/^/    /'

if ! echo "$VERSION_OUTPUT" | grep -qF "${LEAMAS_EXPECTED_COMMIT}"; then
	fail "the provisioned executable does not report the pinned source commit ${LEAMAS_EXPECTED_COMMIT}."
fi

if ! echo "$VERSION_OUTPUT" | grep -qF "version: ${LEAMAS_VERSION}"; then
	fail "the provisioned executable does not report the pinned version ${LEAMAS_VERSION}."
fi

echo "  sha256       : $(sha256sum "$TARGET" 2>/dev/null | awk '{print $1}' || shasum -a 256 "$TARGET" | awk '{print $1}')"
echo "provisioning OK: ${TARGET}"
