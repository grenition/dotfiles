# Aliases

alias q="exit"
alias c="clear"

alias n="nvim ."
alias g="lazygit"
alias d="lazydocker"
alias k9s='TCELL_TRUECOLOR=disable k9s'

alias gl="glances"

mkwt() {
    if (( $# != 1 )) || [[ -z "$1" ]]; then
        print -u2 'Usage: mkwt <branch>'
        return 1
    fi

    local git_dir worktree
    git_dir=$(git rev-parse --path-format=absolute --git-common-dir) || return
    worktree="$git_dir/wt/$1"
    git worktree add -b "$1" -- "$worktree" HEAD && builtin cd -- "$worktree"
}

cdwt() {
    local listing field worktree
    local -a worktrees
    listing=$(git worktree list --porcelain -z) || return

    for field in "${(@0)listing}"; do
        [[ "$field" == 'worktree '* ]] || continue
        worktree=${field#worktree }
        [[ -d "$worktree" ]] && worktrees+=("$worktree")
    done

    (( ${#worktrees} )) || return 1
    worktree=$(
        printf '%s\0' "${worktrees[@]}" |
            fzf --read0 --print0 --height='~40%' --min-height=3 --layout=reverse --info=inline --prompt='worktree> '
    ) || return
    builtin cd -- "${worktree%$'\0'}"
}
