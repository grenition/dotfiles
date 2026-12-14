# Aliases

alias q="exit"
alias c="clear"

alias n="nvim ."
alias g="lazygit"
alias h="hunk-review"
alias d="lazydocker"
alias k9s='TCELL_TRUECOLOR=disable k9s'

alias gl="glances"

mkwt() {
    local usage='Usage: mkwt <branch> [-b <base>]'
    local branch base=HEAD

    if (( $# == 1 )); then
        branch=$1
    elif (( $# == 3 )) && [[ "$2" == '-b' ]]; then
        branch=$1 base=$3
    else
        print -u2 "$usage"
        return 1
    fi
    [[ -n "$branch" && -n "$base" ]] || { print -u2 "$usage"; return 1 }

    local git_dir worktree
    git_dir=$(git rev-parse --path-format=absolute --git-common-dir) || return
    worktree="$git_dir/wt/$branch"
    git worktree add --no-track -b "$branch" -- "$worktree" "$base" && builtin cd -- "$worktree"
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
