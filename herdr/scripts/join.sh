#!/bin/sh
set -eu

tab=$("$HERDR_BIN_PATH" tab list --workspace "$HERDR_ACTIVE_WORKSPACE_ID" |
  jq -r --arg current "$HERDR_ACTIVE_TAB_ID" '
    .result.tabs | to_entries[] | select(.value.tab_id != $current) |
    [.value.tab_id, .key + 1, .value.label] | @tsv
  ' |
  fzf --layout=reverse --prompt='Move pane to tab> ' \
    --delimiter='\t' --with-nth=2.. --accept-nth=1 --exit-0) || exit 0

[ -n "$tab" ] || exit 0
exec "$HERDR_BIN_PATH" pane move "$HERDR_ACTIVE_PANE_ID" --tab "$tab" --split right --focus
