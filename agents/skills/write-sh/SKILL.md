---
name: write-sh
description: Write and refactor small shell scripts so their behavior is easy to follow and extend.
---

- Give each script one responsibility. Keep its main flow readable from top to bottom.
- Extract a named function when several commands form one operation or when callers would otherwise duplicate logic. Keep straightforward commands inline.
- When a script supports several actions, use a short `case` to dispatch them. Keep each action’s logic together so adding one requires few changes elsewhere.
- Give variables one meaning. Assign positional arguments descriptive names when they are used across several steps.
- Follow the surrounding indentation. Separate logical steps with blank lines, wrap long invocations at argument boundaries, and expand dense one-liners into ordinary conditionals or loops.
- Default to POSIX sh. Use Bash when the script needs its features and match the shebang to the interpreter.
- Quote variable expansions. Resolve repository paths relative to the script.
- Keep repeated runs predictable and preserve unrelated user files.
- Add backups, migrations, options, and defensive checks only for concrete task requirements.
- Print actions and version changes during installation or updates.
- Check syntax with the target shell. When refactoring, verify that the affected actions and failure paths still behave as intended within the user's authorized scope.
