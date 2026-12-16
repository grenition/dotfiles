#!/bin/sh
set -eu

pane=$HERDR_ACTIVE_PANE_ID
key=$1
direction=$2

if "$HERDR_BIN_PATH" pane process-info --pane "$pane" |
  jq -e 'any(.result.process_info.foreground_processes[]; .name == "nvim")' >/dev/null
then
  exec "$HERDR_BIN_PATH" pane send-keys "$pane" "alt+$key"
fi

exec "$HERDR_BIN_PATH" pane focus --pane "$pane" --direction "$direction"
