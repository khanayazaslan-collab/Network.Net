#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CHECK="$(mktemp -d /tmp/network-clean-build-XXXXXX)"
trap 'rm -rf "$CHECK"' EXIT
printf 'Preparing isolated clean build in %s\n' "$CHECK"
git -C "$ROOT" archive HEAD | tar -x -C "$CHECK"
# Include pending manifest changes, not local node_modules or secrets.
cp "$ROOT/package.json" "$ROOT/pnpm-lock.yaml" "$CHECK/"
cd "$CHECK"
printf '\nInstalling pinned pnpm 9 dependencies from lockfile\n'
corepack pnpm@9.12.0 install --frozen-lockfile
printf '\nChecking transformed JSX runtime from clean root\n'
node -e "console.log(require.resolve('react-native-css-interop/jsx-runtime'))"
printf '\nBuilding API and Expo web from the clean dependency tree\n'
corepack pnpm@9.12.0 build
printf '\nClean production bundle and web export passed\n'
