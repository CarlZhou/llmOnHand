#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. Modified for llmOnHand on 2026-12-14.

set -eu

# The hooks ran with the runtime's APPDIR; keep it to undo their exports in host mode.
llmonhand_hook_appdir="${APPDIR:-}"

# Bundled ELF objects use $ORIGIN RUNPATHs; display and driver libraries stay host-owned.
APPDIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
PATH="$APPDIR/usr/bin:$APPDIR/usr/sbin:${PATH:-/usr/local/bin:/usr/bin:/bin}"
export APPDIR PATH

# Host mode runs a copy of the executable whose $ORIGIN/../lib RUNPATH reaches nothing, so the
# whole GTK/WebKit stack comes from the host. Undo the gtk and gstreamer hook exports that pin
# GTK, GIO, GSettings and GStreamer to the bundle; their inherited values are already gone.
llmonhand_host_env() {
  unset GTK_DATA_PREFIX GTK_EXE_PREFIX GTK_PATH GTK_IM_MODULE_FILE GDK_PIXBUF_MODULE_FILE \
    GSETTINGS_SCHEMA_DIR GIO_MODULE_DIR GIO_EXTRA_MODULES GST_REGISTRY_REUSE_PLUGIN_SCANNER \
    GST_PLUGIN_SYSTEM_PATH_1_0 GST_PLUGIN_PATH_1_0 GST_PLUGIN_SCANNER_1_0 GST_PTP_HELPER_1_0
  # The hook forces Adwaita unless the user asked for a theme through APPIMAGE_GTK_THEME.
  [ "${APPIMAGE_GTK_THEME+x}" = x ] || unset GTK_THEME
  # A bundled-mode parent relaunching (an in-app update) passes its Jammy font policy back in.
  case "${FONTCONFIG_FILE:-}" in
    */llmonhand-studio/fonts-*.conf | */usr/etc/fonts/llmonhand-appimage.conf) unset FONTCONFIG_FILE ;;
  esac
  [ "${XDG_DATA_DIRS+x}" = x ] || return 0
  llmonhand_hooked="${llmonhand_hook_appdir:-$APPDIR}"
  # Each pass through the hooks (a relaunch) prepends the same prefix again.
  for llmonhand_root in "$llmonhand_hooked" "$APPDIR"; do
    while :; do
      case "$XDG_DATA_DIRS" in
        "$llmonhand_root/usr/share:/usr/share:"*)
          XDG_DATA_DIRS="${XDG_DATA_DIRS#"$llmonhand_root/usr/share:/usr/share:"}" ;;
        *) break ;;
      esac
    done
  done
  llmonhand_rest="$XDG_DATA_DIRS"
  llmonhand_kept=
  llmonhand_first=1
  while :; do
    llmonhand_entry="${llmonhand_rest%%:*}"
    case "$llmonhand_entry" in
      "$APPDIR" | "$APPDIR"/* | "$llmonhand_hooked" | "$llmonhand_hooked"/*) ;;
      *)
        if [ -n "$llmonhand_first" ]; then
          llmonhand_kept="$llmonhand_entry"
          llmonhand_first=
        else
          llmonhand_kept="$llmonhand_kept:$llmonhand_entry"
        fi
        ;;
    esac
    case "$llmonhand_rest" in
      *:*) llmonhand_rest="${llmonhand_rest#*:}" ;;
      *) break ;;
    esac
  done
  # Empty or unset both give GLib's default /usr/local/share:/usr/share.
  if [ -n "$llmonhand_kept" ]; then
    XDG_DATA_DIRS="$llmonhand_kept"
  else
    unset XDG_DATA_DIRS
  fi
  unset llmonhand_hooked llmonhand_root llmonhand_rest llmonhand_kept llmonhand_first llmonhand_entry
}

# LLMONHAND_APPIMAGE_WEBKIT=auto (default) uses a host WebKitGTK >= 2.54 when the probe proves the
# host stack and its appindicator load and its GStreamer has autoaudiosink; host forces it;
# bundled, or anything else, keeps the bundle.
llmonhand_host_exe="$APPDIR/usr/bin/host/llmonhand-studio"
llmonhand_webkit_request="${LLMONHAND_APPIMAGE_WEBKIT:-auto}"
llmonhand_webkit_mode=bundled
llmonhand_webkit_detail=
if [ ! -f "$llmonhand_host_exe" ] || [ ! -x "$llmonhand_host_exe" ]; then
  llmonhand_webkit_detail="reason: no host copy"
else
  case "$llmonhand_webkit_request" in
    host)
      llmonhand_webkit_mode=host
      llmonhand_webkit_detail="override, LLMONHAND_APPIMAGE_WEBKIT=host"
      ;;
    bundled)
      llmonhand_webkit_detail="reason: override"
      ;;
    auto)
      if ! command -v timeout >/dev/null 2>&1; then
        llmonhand_webkit_detail="reason: no timeout"
      else
        llmonhand_probe_rc=0
        llmonhand_probe_out=$(
          llmonhand_host_env
          unset LD_LIBRARY_PATH
          cd / && exec timeout -k 1 5 "$llmonhand_host_exe" --llmonhand-webkit-probe </dev/null 2>/dev/null
        ) || llmonhand_probe_rc=$?
        llmonhand_probe_version=
        case "$llmonhand_probe_out" in
          *'
'*) ;;
          *)
            llmonhand_probe_version="$(printf '%s\n' "$llmonhand_probe_out" |
              sed -n 's/^webkit=\([0-9]\{1,4\}\)\.\([0-9]\{1,4\}\)\.\([0-9]\{1,4\}\)$/\1.\2.\3/p')"
            ;;
        esac
        if [ "$llmonhand_probe_rc" -ne 0 ]; then
          llmonhand_webkit_detail="reason: probe exit $llmonhand_probe_rc"
        elif [ -z "$llmonhand_probe_version" ]; then
          llmonhand_webkit_detail="reason: unrecognized probe output"
        else
          llmonhand_probe_major="${llmonhand_probe_version%%.*}"
          llmonhand_probe_minor="${llmonhand_probe_version#*.}"
          llmonhand_probe_minor="${llmonhand_probe_minor%%.*}"
          if [ "$llmonhand_probe_major" -gt 2 ] ||
            { [ "$llmonhand_probe_major" -eq 2 ] && [ "$llmonhand_probe_minor" -ge 54 ]; }; then
            llmonhand_webkit_mode=host
            llmonhand_webkit_detail="host WebKitGTK $llmonhand_probe_version, LLMONHAND_APPIMAGE_WEBKIT=auto"
          else
            llmonhand_webkit_detail="reason: version $llmonhand_probe_version < 2.54"
          fi
          unset llmonhand_probe_major llmonhand_probe_minor
        fi
        unset llmonhand_probe_rc llmonhand_probe_out llmonhand_probe_version
      fi
      ;;
    *)
      llmonhand_webkit_detail="reason: invalid override '$(printf '%s' "$llmonhand_webkit_request" |
        tr -c 'A-Za-z0-9._-' '?' | cut -c 1-32)'"
      ;;
  esac
fi

if [ "$llmonhand_webkit_mode" = bundled ]; then
  # Keep Jammy's Skia off host COLRv1 fonts. Fontconfig 2.13 misresolves relative paths, so write
  # this mount's absolute path (XML/sed-encoded; the AppImage name is in it) into user state.
  llmonhand_fonts_template="$APPDIR/usr/etc/fonts/llmonhand-appimage.conf"
  llmonhand_fonts_state="${XDG_RUNTIME_DIR:-${XDG_CACHE_HOME:-${HOME:-}/.cache}}/llmonhand-studio"
  FONTCONFIG_FILE="$llmonhand_fonts_template"
  if [ -r "$llmonhand_fonts_template" ] &&
    mkdir -p "$llmonhand_fonts_state" 2>/dev/null &&
    llmonhand_fonts_appdir="$(printf '%s' "$APPDIR" | sed \
      -e 's,&,\&amp;,g' -e 's,<,\&lt;,g' -e 's,>,\&gt;,g' \
      -e 's,\\,\\\\,g' -e 's,&,\\&,g' -e 's,|,\\|,g')" &&
    sed "s|@APPDIR@|$llmonhand_fonts_appdir|g" "$llmonhand_fonts_template" \
      >"$llmonhand_fonts_state/fonts-${APPDIR##*/}.conf" 2>/dev/null; then
    FONTCONFIG_FILE="$llmonhand_fonts_state/fonts-${APPDIR##*/}.conf"
    for llmonhand_stale in "$llmonhand_fonts_state"/fonts-*.conf; do
      [ -f "$llmonhand_stale" ] || continue
      [ "$llmonhand_stale" != "$FONTCONFIG_FILE" ] || continue
      llmonhand_stale_mount="$(sed -n 's|^[[:space:]]*<dir>\(.*\)/usr/share/llmonhand/fonts</dir>.*|\1|p' \
        "$llmonhand_stale" 2>/dev/null | head -1 |
        sed -e 's,&lt;,<,g' -e 's,&gt;,>,g' -e 's,&amp;,\&,g')"
      [ -n "$llmonhand_stale_mount" ] && [ -d "$llmonhand_stale_mount" ] || rm -f "$llmonhand_stale"
    done
    unset llmonhand_stale llmonhand_stale_mount
  fi
  export FONTCONFIG_FILE
  unset llmonhand_fonts_appdir llmonhand_fonts_template llmonhand_fonts_state
fi

# An inherited LD_LIBRARY_PATH would put host GLib/GTK/WebKit before the bundle's RUNPATHs.
# Managed children still get the saved value; the guard keeps a restart from erasing it.
if [ "${LD_LIBRARY_PATH+x}" = x ]; then
  LLMONHAND_HOST_LD_LIBRARY_PATH="$LD_LIBRARY_PATH"
  export LLMONHAND_HOST_LD_LIBRARY_PATH
  unset LD_LIBRARY_PATH
fi

# Overwrite any inherited value so a relaunch re-decides; the app reads it to pick its plan.
LLMONHAND_APPIMAGE_WEBKIT_MODE="$llmonhand_webkit_mode"
export LLMONHAND_APPIMAGE_WEBKIT_MODE
printf 'llmonhand-studio: AppImage WebKitGTK runtime=%s (%s)\n' \
  "$llmonhand_webkit_mode" "$llmonhand_webkit_detail" >&2

# A relaunch inherits this launch's atk-bridge default; drop it so the new launch re-decides.
if [ -n "${LLMONHAND_APPIMAGE_NO_AT_BRIDGE:-}" ]; then
  unset NO_AT_BRIDGE LLMONHAND_APPIMAGE_NO_AT_BRIDGE
fi
# Bundled WebKit's web process aborts on KDE Plasma once AT-SPI clients query it (#15260), so
# atk-bridge stays off unless NO_AT_BRIDGE is set (0 keeps it); process.rs reads the marker.
if [ "$llmonhand_webkit_mode" = bundled ]; then
  case ":${XDG_CURRENT_DESKTOP:-}:" in
  *:KDE:*)
    if [ "${NO_AT_BRIDGE+x}" != x ]; then
      NO_AT_BRIDGE=1
      LLMONHAND_APPIMAGE_NO_AT_BRIDGE=1
      export NO_AT_BRIDGE LLMONHAND_APPIMAGE_NO_AT_BRIDGE
      printf 'llmonhand-studio: atk-bridge off on KDE (#15260); set NO_AT_BRIDGE=0 to keep it\n' >&2
    fi
    ;;
  esac
fi

# WebKitGTK resolves its helpers relative to its /usr prefix.
cd "$APPDIR/usr"

if [ "$llmonhand_webkit_mode" = host ]; then
  llmonhand_host_env
  unset llmonhand_hook_appdir llmonhand_host_exe llmonhand_webkit_request llmonhand_webkit_mode \
    llmonhand_webkit_detail
  exec "$APPDIR/usr/bin/host/llmonhand-studio" "$@"
fi
unset llmonhand_hook_appdir llmonhand_host_exe llmonhand_webkit_request llmonhand_webkit_mode \
  llmonhand_webkit_detail
exec "$APPDIR/usr/bin/llmonhand-studio" "$@"
