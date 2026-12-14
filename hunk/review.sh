#!/bin/sh
set -eu

base=$(git rev-parse --verify --quiet --symbolic HEAD || git hash-object -t tree /dev/null)

theme=${TMUX_POPUP_THEME:-}
if [ -z "$theme" ] && [ -n "${TMUX:-}" ]; then
    theme=$(tmux display-message -p '#{client_theme}' 2>/dev/null || true)
fi

case "$theme" in
    light|dark) set -- --theme "workspace-$theme" "$@" ;;
esac

exec hunk diff "$base" "$@"
