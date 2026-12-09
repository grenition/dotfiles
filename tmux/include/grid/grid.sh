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

ordered_panes() {
    tm list-panes -t "$window_id" -f "$1" -F '#{pane_top} #{pane_left} #{pane_id} #{pane_width}' |
        sort -k1,1n -k2,2n
}

describe_rows() {
    ordered_panes '#{!:#{pane_floating_flag}}' | awk -v target="$target_pane" '
        function print_row() {
            print first_pane, last_pane, pane_count, last_pane_width, target_column
        }

        NR == 1 || $1 != row_top {
            if (NR > 1) print_row()
            row_top = $1
            first_pane = $3
            pane_count = 0
            target_column = 0
        }

        {
            last_pane = $3
            last_pane_width = $4
            pane_count++
            if ($3 == target) target_column = pane_count
        }

        END { if (NR) print_row() }
    '
}

balance() {
    current_rows=$(describe_rows)
    [ -n "$current_rows" ] || return 0
    row_count=$(printf '%s\n' "$current_rows" | awk 'END { print NR }')
    available_height=$((window_height - row_count + 1 - border_lines))
    base_height=$((available_height / row_count))
    taller_rows=$((available_height % row_count))
    row_number=0
    commands=""

    while read -r first_pane last_pane pane_count last_pane_width target_column; do
        row_number=$((row_number + 1))
        if [ "$pane_count" -gt 1 ]; then
            commands="$commands select-layout -E -t $first_pane ;"
        fi
        if [ "$row_number" -lt "$row_count" ]; then
            desired_height=$base_height
            if [ "$row_number" -le "$taller_rows" ]; then
                desired_height=$((desired_height + 1))
            fi
            commands="$commands if-shell -F -t $first_pane '#{!=:#{pane_height},$desired_height}' { resize-pane -t $first_pane -y $desired_height } ;"
        fi
    done <<EOF_ROWS
$current_rows
EOF_ROWS

    [ -z "$commands" ] || tm if-shell -F -t "$window_id" \
        '#{&&:#{@grid},#{==:#{window_zoomed_flag},0}}' "$commands"
}

no_room() {
    tm display-message -t "$target_pane" "Not enough room for another grid $action"
    exit 0
}

apply_splits() {
    if ! created_panes=$(tm "$@"); then
        while IFS= read -r pane_id && [ -n "$pane_id" ]; do
            tm kill-pane -t "$pane_id"
        done <<EOF_PANES
$created_panes
EOF_PANES
        balance
        return 1
    fi
    balance
}

split_column() {
    target_row_end=
    set --
    while read -r first_pane last_pane pane_count last_pane_width target_column; do
        [ "$window_width" -ge "$((2 * pane_count + 1))" ] || no_room
        if [ "$last_pane_width" -lt 3 ]; then
            set -- "$@" resize-pane -t "$last_pane" -x 3 ';'
        fi
        set -- "$@" split-window -dhP -F '#{pane_id}' -t "$last_pane" -l 1 -c "$target_cwd" ';'
        if [ "$target_column" -gt 0 ]; then
            target_row_end=$last_pane
        fi
    done <<EOF_ROWS
$rows
EOF_ROWS
    [ -n "$target_row_end" ] || return 0
    apply_splits "$@" && tm select-pane -R -t "$target_row_end"
}

split_row() {
    row_count=0
    max_columns=0
    focus_column=
    while read -r first_pane last_pane pane_count last_pane_width target_column; do
        row_count=$((row_count + 1))
        if [ "$pane_count" -gt "$max_columns" ]; then
            max_columns=$pane_count
        fi
        if [ "$target_column" -gt 0 ]; then
            focus_column=$target_column
        fi
    done <<EOF_ROWS
$rows
EOF_ROWS
    [ -n "$focus_column" ] || return 0
    [ "$window_height" -ge "$((2 * row_count + 1 + border_lines))" ] || no_room

    new_row_height=1
    [ "$border_status" != bottom ] || new_row_height=2
    set -- split-window -dfvP -F '#{pane_id}' -t "$target_pane" -l "$new_row_height" -c "$target_cwd" ';'
    new_columns=1
    while [ "$new_columns" -lt "$max_columns" ]; do
        set -- "$@" split-window -dhbP -F '#{pane_id}' -t "$window_id.{bottom-right}" -l 1 -c "$target_cwd" ';'
        new_columns=$((new_columns + 1))
    done

    apply_splits "$@" || return
    focus_pane=$(ordered_panes '#{&&:#{!:#{pane_floating_flag}},#{pane_at_bottom}}' |
        awk -v column="$focus_column" 'NR == column { print $3 }')
    [ -n "$focus_pane" ] && tm select-pane -t "$focus_pane"
}

if [ "$action" = balance ]; then
    [ "$zoomed" = 1 ] || balance
    exit
fi

if [ "$zoomed" = 1 ]; then
    restore_zoom_pane=$active_pane
    tm resize-pane -Z -t "$target_pane" || exit
fi

rows=$(describe_rows)
[ -n "$rows" ] || exit 0
target_cwd="#{P:#{?#{==:#{pane_id},$target_pane},#{pane_current_path},}}"
case "$action" in
    column) split_column || exit ;;
    row) split_row || exit ;;
esac
restore_zoom_pane=
