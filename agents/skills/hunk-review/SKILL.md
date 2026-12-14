---
name: hunk-review
description: Use when the user asks to inspect a live Hunk diff, respond to review comments, or fix issues flagged in Hunk.
---

Load the installed Hunk instructions with `hunk skill show hunk-review`. If this version lacks `show`, read the file returned by `hunk skill path hunk-review`.

Use `hunk session` commands to work with the user's open review. If several windows match the worktree, use `hunk session list --json` to identify the right session and target it by ID.

If no matching review is open, ask the user to run `h` in the worktree or press `Shift+E` in LazyGit's Files panel. Closing the window discards its notes.
