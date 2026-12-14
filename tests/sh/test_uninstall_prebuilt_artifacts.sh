#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.
# uninstall.sh must remove the prebuilt siblings and their .install.lock files, since one stray
# lock makes the final `rmdir ~/.llmonhand` fail. Runs the real uninstaller on a fixture HOME.
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
UNINSTALL_SH="$SCRIPT_DIR/../../scripts/uninstall.sh"
PASS=0
FAIL=0

# Skip on WSL: the real uninstaller reaches host state outside the fixture HOME there.
if grep -qi microsoft /proc/version 2>/dev/null; then
    echo "  SKIP: WSL -- the uninstall body reaches Windows-side state outside the fixture"
    exit 0
fi

_TMP_ROOT=$(mktemp -d)
trap 'rm -rf "$_TMP_ROOT"' EXIT

unset LLMONHAND_STUDIO_HOME STUDIO_HOME LLMONHAND_UNINSTALL_ROCM
# audio.cpp's link farm sits beside the HF hub cache these name; the default is under HOME.
unset HF_HUB_CACHE HUGGINGFACE_HUB_CACHE HF_HOME XDG_CACHE_HOME
TMPDIR="$_TMP_ROOT/tmp"
export TMPDIR
mkdir -p "$TMPDIR"
XDG_RUNTIME_DIR="$_TMP_ROOT/run"
export XDG_RUNTIME_DIR
mkdir -p "$XDG_RUNTIME_DIR"

assert_gone() {
    if [ -e "$2" ] || [ -L "$2" ]; then
        echo "  FAIL: $1 (still present: $2)"; FAIL=$((FAIL + 1))
    else
        echo "  PASS: $1"; PASS=$((PASS + 1))
    fi
}

assert_kept() {
    if [ -e "$2" ] || [ -L "$2" ]; then
        echo "  PASS: $1"; PASS=$((PASS + 1))
    else
        echo "  FAIL: $1 (missing: $2)"; FAIL=$((FAIL + 1))
    fi
}

# Explicit mktemp template: BSD mktemp without one implies -t and lands outside _TMP_ROOT.
make_home() {
    FIXTURE_HOME=$(mktemp -d "$_TMP_ROOT/home.XXXXXX")
    mkdir -p "$FIXTURE_HOME/.llmonhand/studio/llmonhand_studio/bin" \
             "$FIXTURE_HOME/.llmonhand/llama.cpp/build/bin" \
             "$FIXTURE_HOME/.llmonhand/node/bin" \
             "$FIXTURE_HOME/.llmonhand/whisper.cpp/build/bin" \
             "$FIXTURE_HOME/.llmonhand/audio.cpp" \
             "$FIXTURE_HOME/.cache/huggingface/hub/models--audio-cpp--audio.cpp-gguf" \
             "$FIXTURE_HOME/.cache/huggingface/llmonhand-audiocpp-links/kokoro" \
             "$TMPDIR/llmonhand-audiocpp-home-$(id -u)/.config" \
             "$TMPDIR/llmonhand-audiocpp-home-not-this-user" \
             "$FIXTURE_HOME/.llmonhand/.cache" \
             "$FIXTURE_HOME/.llmonhand/.staging" \
             "$FIXTURE_HOME/.local/share/llmonhand" \
             "$FIXTURE_HOME/.local/bin"
    : > "$FIXTURE_HOME/.llmonhand/studio/llmonhand_studio/bin/llmonhand"
    : > "$FIXTURE_HOME/.llmonhand/studio/llmonhand_studio/.llmonhand-studio-owned"
    : > "$FIXTURE_HOME/.llmonhand/llama.cpp/build/bin/llama-server"
    : > "$FIXTURE_HOME/.llmonhand/node/bin/node"
    : > "$FIXTURE_HOME/.llmonhand/whisper.cpp/build/bin/whisper-server"
    : > "$FIXTURE_HOME/.llmonhand/audio.cpp/audiocpp_server"
    : > "$FIXTURE_HOME/.llmonhand/audio.cpp/.llmonhand-studio-owned"
    : > "$FIXTURE_HOME/.cache/huggingface/hub/models--audio-cpp--audio.cpp-gguf/model.gguf"
    : > "$FIXTURE_HOME/.cache/huggingface/llmonhand-audiocpp-links/kokoro/model.gguf"
    : > "$FIXTURE_HOME/.llmonhand/.llama.cpp.install.lock"
    : > "$FIXTURE_HOME/.llmonhand/.node.install.lock"
    : > "$FIXTURE_HOME/.llmonhand/.whisper.cpp.install.lock"
    : > "$FIXTURE_HOME/.llmonhand/.audio.cpp.install.lock"
    : > "$FIXTURE_HOME/.llmonhand/.audio.cpp.install.lock.stale.4242"
    # Abandoned locks are renamed, not deleted, so they accumulate across interrupted runs.
    : > "$FIXTURE_HOME/.llmonhand/.node.install.lock.stale.12345"
    : > "$FIXTURE_HOME/.llmonhand/.llama.cpp.install.lock.stale.6789"
    ln -s "$FIXTURE_HOME/.llmonhand/studio/llmonhand_studio/bin/llmonhand" \
          "$FIXTURE_HOME/.local/bin/llmonhand"
}

echo "=== every prebuilt artifact is removed, then ~/.llmonhand is pruned ==="

make_home
HOME="$FIXTURE_HOME" sh "$UNINSTALL_SH" > "$_TMP_ROOT/out.log" 2>&1 || {
    echo "  FAIL: uninstall exited $?"; FAIL=$((FAIL + 1)); cat "$_TMP_ROOT/out.log"; }

assert_gone "studio install dir"        "$FIXTURE_HOME/.llmonhand/studio"
assert_gone "llama.cpp prebuilt"        "$FIXTURE_HOME/.llmonhand/llama.cpp"
assert_gone "node runtime"              "$FIXTURE_HOME/.llmonhand/node"
assert_gone "whisper.cpp prebuilt"      "$FIXTURE_HOME/.llmonhand/whisper.cpp"
assert_gone "audio.cpp prebuilt"        "$FIXTURE_HOME/.llmonhand/audio.cpp"
assert_gone "prebuilt cache"           "$FIXTURE_HOME/.llmonhand/.cache"
assert_gone "staging dir"               "$FIXTURE_HOME/.llmonhand/.staging"
assert_gone "llama.cpp install lock"    "$FIXTURE_HOME/.llmonhand/.llama.cpp.install.lock"
assert_gone "node install lock"         "$FIXTURE_HOME/.llmonhand/.node.install.lock"
assert_gone "whisper.cpp install lock"  "$FIXTURE_HOME/.llmonhand/.whisper.cpp.install.lock"
assert_gone "audio.cpp install lock"    "$FIXTURE_HOME/.llmonhand/.audio.cpp.install.lock"
assert_gone "stale audio.cpp lock"      "$FIXTURE_HOME/.llmonhand/.audio.cpp.install.lock.stale.4242"
assert_gone "audio.cpp model link farm" "$FIXTURE_HOME/.cache/huggingface/llmonhand-audiocpp-links"
assert_kept "the HF cache itself stays" "$FIXTURE_HOME/.cache/huggingface/hub/models--audio-cpp--audio.cpp-gguf/model.gguf"
assert_gone "audio.cpp scratch home"    "$TMPDIR/llmonhand-audiocpp-home-$(id -u)"
assert_kept "another user's is kept"    "$TMPDIR/llmonhand-audiocpp-home-not-this-user"
assert_gone "stale node lock"           "$FIXTURE_HOME/.llmonhand/.node.install.lock.stale.12345"
assert_gone "stale llama.cpp lock"      "$FIXTURE_HOME/.llmonhand/.llama.cpp.install.lock.stale.6789"
assert_gone "~/.llmonhand is pruned"      "$FIXTURE_HOME/.llmonhand"
assert_gone "CLI shim"                  "$FIXTURE_HOME/.local/bin/llmonhand"

echo "=== user content under ~/.llmonhand is never removed ==="

# rmdir refuses a non-empty directory, which is what protects user files. The
# uninstaller must still clear its own artifacts around them.
make_home
mkdir -p "$FIXTURE_HOME/.llmonhand/my-own-models"
: > "$FIXTURE_HOME/.llmonhand/my-own-models/keep-me.gguf"
: > "$FIXTURE_HOME/.llmonhand/notes.txt"
HOME="$FIXTURE_HOME" sh "$UNINSTALL_SH" > "$_TMP_ROOT/out2.log" 2>&1 || {
    echo "  FAIL: uninstall exited $?"; FAIL=$((FAIL + 1)); cat "$_TMP_ROOT/out2.log"; }

assert_kept "a user directory survives"        "$FIXTURE_HOME/.llmonhand/my-own-models/keep-me.gguf"
assert_kept "a user file survives"             "$FIXTURE_HOME/.llmonhand/notes.txt"
assert_kept "~/.llmonhand kept for user content" "$FIXTURE_HOME/.llmonhand"
assert_gone "artifacts still cleared"          "$FIXTURE_HOME/.llmonhand/whisper.cpp"
assert_gone "locks still cleared"              "$FIXTURE_HOME/.llmonhand/.node.install.lock"

echo "=== an unmarked ~/.llmonhand/audio.cpp is the user's own build ==="

make_home
rm -f "$FIXTURE_HOME/.llmonhand/audio.cpp/.llmonhand-studio-owned"
HOME="$FIXTURE_HOME" sh "$UNINSTALL_SH" > "$_TMP_ROOT/out4.log" 2>&1 || {
    echo "  FAIL: uninstall exited $?"; FAIL=$((FAIL + 1)); cat "$_TMP_ROOT/out4.log"; }

assert_kept "an unmarked audio.cpp build survives" "$FIXTURE_HOME/.llmonhand/audio.cpp/audiocpp_server"
assert_gone "marked siblings still go"             "$FIXTURE_HOME/.llmonhand/whisper.cpp"

echo "=== a missing ~/.llmonhand is a clean no-op ==="

FIXTURE_HOME=$(mktemp -d "$_TMP_ROOT/empty.XXXXXX")
if HOME="$FIXTURE_HOME" sh "$UNINSTALL_SH" > "$_TMP_ROOT/out3.log" 2>&1; then
    echo "  PASS: uninstalling a machine with no install exits 0"; PASS=$((PASS + 1))
else
    echo "  FAIL: uninstalling a machine with no install exited $?"; FAIL=$((FAIL + 1))
fi

echo ""
echo "Results: $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]
