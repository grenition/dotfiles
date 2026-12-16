#!/usr/bin/env bash
set -euo pipefail

tab=$HERDR_ACTIVE_TAB_ID

confirm() {
  read -rsn1 -p "$1 (y/N) " answer
  [[ "$answer" == [yY] ]]
}

case "$1" in
  tab)
    confirm "Close this tab and all its panes?" || exit 0
    count=$("$HERDR_BIN_PATH" workspace get "$HERDR_ACTIVE_WORKSPACE_ID" | jq -er '.result.workspace.tab_count')
    if (( count == 1 )); then
      echo
      confirm "Last tab. Close the workspace group too?" || exit 0
    fi
    exec "$HERDR_BIN_PATH" tab close "$tab"
    ;;
  others)
    confirm "Close all other panes in this tab?" || exit 0
    panes=$("$HERDR_BIN_PATH" pane layout --pane "$HERDR_ACTIVE_PANE_ID" |
      jq -r --arg tab "$tab" --arg keep "$HERDR_ACTIVE_PANE_ID" '
        .result.layout | select(.tab_id == $tab) | .panes[] | select(.pane_id != $keep) | .pane_id
      ')
    [[ -n "$panes" ]] || exit 0
    while read -r pane; do
      "$HERDR_BIN_PATH" pane close "$pane" >/dev/null
    done <<< "$panes"
    ;;
esac
