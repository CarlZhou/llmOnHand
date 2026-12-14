#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.
# A package index that lags PyPI must not make every install unsatisfiable (#14031): install.sh lowers its
# llmonhand / unsloth-zoo floors to the newest release that index has, and only then. uv is a stub.
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
. "$SCRIPT_DIR/_harness.sh"
INSTALL_SH="${1:-$SCRIPT_DIR/../../install.sh}"
_FUNC_FILE=$(mktemp)
for fn in _rfi_newest _relax_llmonhand_floors_to_index; do
    sed -n "/^${fn}()/,/^}/p" "$INSTALL_SH" >> "$_FUNC_FILE"
done
# shellcheck disable=SC1090
. "$_FUNC_FILE"
rm -f "$_FUNC_FILE"

VENV_DIR=$(mktemp -d)
_VENV_PY="$VENV_DIR/bin/python"
_LLMONHAND_FEED_CEILING_MARKER="$VENV_DIR/llmonhand_feed_ceiling.json"
CALLS="$VENV_DIR/calls"
SUBSTEPS="$VENV_DIR/substeps"
substep() { echo "$1" >> "$SUBSTEPS"; }
export XDG_CONFIG_HOME="$VENV_DIR/xdg" UV_CONFIG_FILE="" XDG_CONFIG_DIRS=""
unset UV_DEFAULT_INDEX UV_INDEX_URL UV_INDEX UV_EXTRA_INDEX_URL UV_EXCLUDE_NEWER UV_EXCLUDE_NEWER_PACKAGE
cd "$VENV_DIR"

# The index serves llmonhand releases $FEED_LLMONHAND_ALL (newest $FEED_LLMONHAND by default) and unsloth-zoo $FEED_ZOO;
# a floor above what it has is unsatisfiable, FEED_DOWN=1 fails every resolve (an unreachable index), and zoo lines
# carry --hash continuations as with uv.toml's generate-hashes.
uv() {
    echo "$*" >> "$CALLS"
    _req=$(cat)
    _of=""; _prev=""
    for _a in "$@"; do [ "$_prev" = "--output-file" ] && _of=$_a; _prev=$_a; done
    [ "${FEED_DOWN:-0}" = 1 ] && return 2
    case "$_req" in
        *">="*)
            [ "$FEED_LLMONHAND" = "$NEED_LLMONHAND" ] && [ "$FEED_ZOO" = "$NEED_ZOO" ] || return 1
            printf 'llmonhand==%s\nunsloth-zoo==%s\n' "$FEED_LLMONHAND" "$FEED_ZOO" > "$_of" ;;
        unsloth-zoo) printf 'unsloth-zoo==%s \\\n    --hash=sha256:00\n' "$FEED_ZOO" > "$_of" ;;
        "llmonhand<="*)
            _best=""
            for _v in ${FEED_LLMONHAND_ALL:-$FEED_LLMONHAND}; do
                [ "$(printf '%s\n%s\n' "$_v" "${_req#llmonhand<=}" | sort -V | tail -n 1)" = "${_req#llmonhand<=}" ] && _best=$_v
            done
            [ -n "$_best" ] || return 1
            printf 'llmonhand==%s\n' "$_best" > "$_of" ;;
    esac
}
NEED_LLMONHAND=2026.10.6; NEED_ZOO=2026.10.6

_run() {
    : > "$CALLS"; : > "$SUBSTEPS"
    _llmonhand_desktop_install_spec=""
    [ -n "${LLMONHAND_DESKTOP_BACKEND_VERSION:-}" ] && _llmonhand_desktop_install_spec="llmonhand>=$LLMONHAND_DESKTOP_BACKEND_VERSION"
    _llmonhand_release_install_spec="${_llmonhand_desktop_install_spec:-llmonhand>=$NEED_LLMONHAND}"
    _unsloth_zoo_install_spec="unsloth-zoo>=$NEED_ZOO"
    _relax_llmonhand_floors_to_index
}

echo "=== index that has the release (PyPI): floors kept, one probe ==="
FEED_LLMONHAND=2026.10.6; FEED_ZOO=2026.10.6
echo stale > "$_LLMONHAND_FEED_CEILING_MARKER"
_run
assert_eq "release floor kept" "llmonhand>=2026.10.6" "$_llmonhand_release_install_spec"
assert_eq "one probe" "1" "$(wc -l < "$CALLS" | tr -d ' ')"
assert_contains "probe ignores dependencies" "$(cat "$CALLS")" "pip compile --python $_VENV_PY --no-deps"
assert_contains "probe never writes a configured output-file" "$(cat "$CALLS")" "--output-file $VENV_DIR/.llmonhand-index-probe.txt"
assert_eq "probe scratch removed" "no" "$([ -f "$VENV_DIR/.llmonhand-index-probe.txt" ] && echo yes || echo no)"
assert_eq "nothing printed" "" "$(cat "$SUBSTEPS")"
assert_eq "a leftover marker is dropped" "no" "$([ -f "$_LLMONHAND_FEED_CEILING_MARKER" ] && echo yes || echo no)"

echo "=== index a week behind: floors lowered to what it has ==="
export UV_DEFAULT_INDEX=https://feed.example/simple
FEED_LLMONHAND=2026.10.3; FEED_ZOO=2026.10.4
_run
assert_eq "release floor lowered" "llmonhand==2026.10.3" "$_llmonhand_release_install_spec"
assert_eq "zoo floor lowered, hash lines and all" "unsloth-zoo==2026.10.4" "$_unsloth_zoo_install_spec"
assert_contains "says why" "$(cat "$SUBSTEPS")" "does not have llmonhand>=2026.10.6 yet; installing llmonhand 2026.10.3"
assert_eq "no marker without Desktop" "no" "$([ -f "$_LLMONHAND_FEED_CEILING_MARKER" ] && echo yes || echo no)"

echo "=== zoo lagging llmonhand on the index: the newest llmonhand that zoo can serve ==="
FEED_LLMONHAND_ALL="2026.10.1 2026.10.2 2026.10.3"; FEED_LLMONHAND=2026.10.3; FEED_ZOO=2026.10.2
_run
assert_eq "llmonhand capped at the zoo" "llmonhand==2026.10.2" "$_llmonhand_release_install_spec"
assert_eq "zoo floor" "unsloth-zoo==2026.10.2" "$_unsloth_zoo_install_spec"
unset FEED_LLMONHAND_ALL; FEED_ZOO=2026.10.3

echo "=== Desktop on that index: its floor too, and the marker it reads ==="
LLMONHAND_DESKTOP_BACKEND_VERSION=2026.10.6
_run
assert_eq "desktop floor lowered" "llmonhand==2026.10.3" "$_llmonhand_desktop_install_spec"
assert_eq "release floor follows" "llmonhand==2026.10.3" "$_llmonhand_release_install_spec"
assert_eq "marker" '{"requested": "2026.10.6", "available": "2026.10.3"}' "$(cat "$_LLMONHAND_FEED_CEILING_MARKER")"
_marker_ok=$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(d["requested"], d["available"])' "$_LLMONHAND_FEED_CEILING_MARKER")
assert_eq "marker is JSON" "2026.10.6 2026.10.3" "$_marker_ok"

echo "=== feed caught up: marker cleared on the next run ==="
FEED_LLMONHAND=2026.10.6; FEED_ZOO=2026.10.6
_run
assert_eq "desktop floor kept" "llmonhand>=2026.10.6" "$_llmonhand_desktop_install_spec"
assert_eq "marker gone" "no" "$([ -f "$_LLMONHAND_FEED_CEILING_MARKER" ] && echo yes || echo no)"
unset LLMONHAND_DESKTOP_BACKEND_VERSION

echo "=== unreachable index: floors kept, the install reports the real error ==="
FEED_DOWN=1
_run
assert_eq "release floor kept" "llmonhand>=2026.10.6" "$_llmonhand_release_install_spec"
assert_eq "zoo floor kept" "unsloth-zoo>=2026.10.6" "$_unsloth_zoo_install_spec"
FEED_DOWN=0

echo "=== upload cutoff alone also counts ==="
unset UV_DEFAULT_INDEX
export UV_EXCLUDE_NEWER=2026-10-09T00:00:00Z
FEED_LLMONHAND=2026.10.3; FEED_ZOO=2026.10.3
_run
assert_eq "release floor lowered" "llmonhand==2026.10.3" "$_llmonhand_release_install_spec"
unset UV_EXCLUDE_NEWER

echo "=== index from uv.toml ==="
mkdir -p "$XDG_CONFIG_HOME/uv"
printf '[[index]]\nurl = "https://feed.example/simple"\ndefault = true\n' > "$XDG_CONFIG_HOME/uv/uv.toml"
_run
assert_eq "release floor lowered" "llmonhand==2026.10.3" "$_llmonhand_release_install_spec"

cd /
rm -rf "${VENV_DIR:?}"
echo ""
echo "Results: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
