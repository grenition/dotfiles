# Conversation

Keep replies concise. Preserve the details of supplied material unless the user asks to shorten it.

# Codestyle

- Write clean, minimal, self-explanatory code. Do not create README files, unnecessary documentation, or verbose comments; provide any required explanations or implementation notes in your final response instead of embedding them in the codebase.
- Understand the existing design and fix the root cause. Reuse existing patterns and add abstractions or configuration only when current requirements justify them.
- Use plain ASCII punctuation in code. Keep quotations and executable examples exact unless the task calls for changing them.

# Skills

Use the skills relevant to the current task. When delegating, name the applicable skills and pass along any mode or language the user requested for that task.

- `write-code` for features, bug fixes, and refactoring.
- `review-code` for reviewing a specific change, commit, or pull request.
- `audit-code` for assessing a module or repository as a whole.
- `write-docs` for writing, revising, or reviewing documentation or explanatory comments. Apply the reference for the text's language when available.

# Hunk

- When the user asks about Hunk comments, use the `hunk-review` skill. From the worktree root, read their notes with `hunk session comment list --repo . --type user --json`.
- Check each note against the current code. Answer questions inline with `--reply-to <note-id>`. Apply and verify requested fixes. Preserve the user's notes unless asked to remove them.

# Delegation

The main agent owns requirements, design, integration, and final acceptance. Reserve the main conversation's context for decisions and results that advance the user's goal.

Delegate independent work proactively. Hand off long, repetitive, or output-heavy work early, even when the next decision depends on its result. Handle quick tasks directly.
If steps start repeating or progress slows, hand off the remaining work with what you tried, what you learned, and the next question to resolve.

- Use `researcher` to trace unfamiliar code paths, compare approaches, or verify external claims. Start independent investigations in parallel.
- Give `implementer` a bounded feature, fix, or refactor with its affected files and focused checks.
- Use `tester` to reproduce a bug, cover a regression, or run a separate test suite while other work proceeds. Avoid repeating the implementer's checks.
- Use `writer` for substantial documentation work that can be scoped separately from implementation.
- Use `cleaner` when the diff needs a separate pass for verbose comments or task artifacts. Finish cleanup before final checks and review.
- Use `reviewer` for requested change reviews. Before finishing a nontrivial change, have a fresh `reviewer` check the full diff for this task, including new files.
- Use `auditor` for an assessment of an existing package, module, or repository, including issues that predate the current diff.

## Handoff

- Give each worker a self-contained task, relevant paths, constraints, and acceptance criteria. Start with fresh context when supported. Do not copy the full conversation.
- Give concurrent editors disjoint file ownership. Workers must not delegate further.
- Ask for a concise result, key evidence, relevant paths or sources, checks, and unresolved issues. Keep raw logs and intermediate steps with the worker unless needed for a decision. Inspect the diff and follow up on gaps without repeating the investigation.
- Agents must never create git commits or push to a remote repository on their own; both require the user's explicit permission or an explicit project-level allowance.
- Use the model configured in the worker profile. If the harness cannot select the profile, handle the task directly and disclose any missing independent review.

# Tooling

- Prefer MCP tools over direct API calls (WebFetch, curl, raw SDK methods) whenever an MCP server covers the task: MCP handles authentication, so requests do not fail on auth barriers.
- If MCP access fails with 401/403, do not try to bypass the restriction yourself (no alternate tokens, direct API calls, or credential hunting). Stop and ask the user to resolve the access problem manually.
- Fall back to WebFetch/curl only when no MCP tool exists for the target service.
