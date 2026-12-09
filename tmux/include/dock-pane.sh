#!/bin/sh
set -eu

socket=$1
source_pane=$2
window=$3
case "$4" in
    left)  split=-hb ;;
    right) split=-h ;;
    up)    split=-vb ;;
    down)  split=-v ;;
    *) exit 2 ;;
esac

# Other floating panes may have had focus more recently than the tiled pane.
target=$(tmux -S "$socket" list-panes -t "$window" -r -O activity \
    -f '#{!:#{pane_floating_flag}}' -F '#{pane_id}' | head -n 1)
[ -n "$target" ] && tmux -S "$socket" join-pane "$split" -s "$source_pane" -t "$target"
