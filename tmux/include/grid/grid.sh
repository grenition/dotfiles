#!/bin/sh

socket_path=$1
target_pane=$2
action=$3

tm() { tmux -S "$socket_path" "$@"; }

cleanup() {
    if [ -n "$restore_zoom_pane" ]; then
        tm if-shell -F -t "$restore_zoom_pane" '#{==:#{window_zoomed_flag},0}' \
            "resize-pane -Z -t $restore_zoom_pane" 2>/dev/null
    fi
    tm wait-for -U "$lock" 2>/dev/null
}

window_id=$(tm display-message -p -t "$target_pane" '#{window_id}' 2>/dev/null) || exit 0
[ -n "$window_id" ] || exit 0
lock="grid:$window_id"
tm wait-for -L "$lock" 2>/dev/null || exit 0

restore_zoom_pane=
trap 'cleanup' 0
trap 'exit 1' HUP INT TERM

window_state=$(tm display-message -p -t "$window_id" \
    '#{?@grid,1,0} #{window_zoomed_flag} #{window_width} #{window_height} #{pane-border-status} #{pane_id}') || exit 0
read -r grid_enabled zoomed window_width window_height border_status active_pane <<EOF_STATE
$window_state
EOF_STATE
[ "$grid_enabled" = 1 ] || exit 0
border_lines=0
[ "$border_status" = off ] || border_lines=1

# Columns are the top level of the layout: panes of one column share pane_left
# and stack from top to bottom.
ordered_panes() {
    tm list-panes -t "$window_id" -f '#{!:#{pane_floating_flag}}' -F '#{pane_left} #{pane_top} #{pane_id}' |
        sort -k1,1n -k2,2n
}

# One line per column, left to right: pane_count target_row.
# target_row is the position of the target pane inside its column, 0 in the others.
describe_columns() {
    ordered_panes | awk -v target="$target_pane" '
        function print_column() {
            print pane_count, target_row
        }

        NR == 1 || $1 != column_left {
            if (NR > 1) print_column()
            column_left = $1
            pane_count = 0
            target_row = 0
        }

        {
            pane_count++
            if ($3 == target) target_row = pane_count
        }

        END { if (NR) print_column() }
    '
}

# Even out column widths, then pane heights in each column; the last column and
# bottom pane keep the remainder. Emit every resize: each one shifts its neighbour,
# so only the live if-shell guard can tell a no-op.
balance() {
    commands=$(ordered_panes | awk \
        -v q="'" \
        -v window_width="$window_width" \
        -v window_height="$window_height" \
        -v border_lines="$border_lines" '
        function resize(pane, dimension, size,   flag) {
            flag = dimension == "width" ? "x" : "y"
            printf "if-shell -F -t %s %s#{!=:#{pane_%s},%d}%s { resize-pane -t %s -%s %d } ;",
                pane, q, dimension, size, q, pane, flag, size
        }

        {
            if (!($1 in pane_count)) order[++column_count] = $1
            pane_count[$1]++
            pane[$1, pane_count[$1]] = $3
        }

        END {
            if (!column_count) exit

            available_width = window_width - column_count + 1
            base_width = int(available_width / column_count)
            wider_columns = available_width % column_count
            for (i = 1; i <= column_count; i++) {
                left = order[i]
                if (i < column_count) {
                    width = base_width + (i <= wider_columns)
                    resize(pane[left, 1], "width", width)
                }

                available_height = window_height - pane_count[left] + 1 - border_lines
                base_height = int(available_height / pane_count[left])
                taller_panes = available_height % pane_count[left]
                for (j = 1; j < pane_count[left]; j++) {
                    height = base_height + (j <= taller_panes)
                    resize(pane[left, j], "height", height)
                }
            }
        }
    ')

    [ -z "$commands" ] || tm if-shell -F -t "$window_id" \
        '#{&&:#{@grid},#{==:#{window_zoomed_flag},0}}' "$commands"
}

no_room() {
    tm display-message -t "$target_pane" "Not enough room for another grid $action"
    exit 0
}

# -f spans the whole window height: the new column stays full height even when
# the target column is already split.
split_column() {
    column_count=$(printf '%s\n' "$columns" | awk 'END { print NR }')
    [ "$window_width" -ge "$((2 * column_count + 1))" ] || no_room
    tm split-window -hf -t "$target_pane" -l 1 -c "$target_cwd" || return 1
    balance
}

split_below() {
    pane_count=$(printf '%s\n' "$columns" | awk '$2 > 0 { print $1 }')
    [ -n "$pane_count" ] || return 0
    [ "$window_height" -ge "$((2 * pane_count + 1 + border_lines))" ] || no_room

    new_pane_height=1
    [ "$border_status" != bottom ] || new_pane_height=2
    tm split-window -v -t "$target_pane" -l "$new_pane_height" -c "$target_cwd" || return 1
    balance
}

if [ "$action" = balance ]; then
    [ "$zoomed" = 1 ] || balance
    exit
fi

if [ "$zoomed" = 1 ]; then
    restore_zoom_pane=$active_pane
    tm resize-pane -Z -t "$target_pane" || exit
fi

columns=$(describe_columns)
[ -n "$columns" ] || exit 0
target_cwd="#{P:#{?#{==:#{pane_id},$target_pane},#{pane_current_path},}}"
case "$action" in
    column) split_column || exit ;;
    below) split_below || exit ;;
esac
restore_zoom_pane=
