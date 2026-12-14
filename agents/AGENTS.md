# Conversation

Condense the input text to its bare essentials without losing the core message.

# Codestyle

- Write clean, minimal, self-explanatory code. Do not create README files, unnecessary documentation, or verbose comments; provide any required explanations or implementation notes in your final response instead of embedding them in the codebase.
- Always implement changes in an architecturally sound, maintainable, and scalable way. Understand the existing design and address the root cause instead of applying local workarounds, hardcoded values, or quick fixes; prefer reusable, configurable solutions that integrate naturally with the system.
- Use plain ASCII punctuation in code. Keep quotations and executable examples exact unless the task calls for changing them.
- When writing, revising, or reviewing documentation or explanatory comments, load and apply the `write-docs` skill if available, including any available reference for the text's language.

# Hunk

- When the user asks about Hunk comments, use the `hunk-review` skill. From the worktree root, read their notes with `hunk session comment list --repo . --type user --json`.
- Check each note against the current code. Answer questions inline with `--reply-to <note-id>`. Apply and verify requested fixes. Preserve the user's notes unless asked to remove them.

# Delegation

- The main conversation is the orchestrator. Delegate separable work that would fill its context with searches, implementation details, or review notes. Handle trivial tasks directly.
- Use `researcher` for code, documentation, and external research, `implementer` for scoped edits and verification, and `reviewer` for independent review of nontrivial changes.
- Run `cleaner` after the main edits once cumulative session changes exceed 200-300 diff lines: fresh-eyes trim of verbose comments, temp-file removal, and a diff and `.gitignore` sanity check.
- Give each worker a self-contained task, relevant paths, constraints, and acceptance criteria. Start with fresh context when supported; do not copy the full conversation.
- Keep requirements, architecture, and final acceptance with the main agent. Ask for conclusions, relevant paths or sources, checks, and unresolved issues. Inspect the diff and follow up on gaps without repeating the investigation.
- Parallelize broad research by independent subtopic. Give concurrent editors disjoint file ownership. Workers must not delegate further.
- Agents must never create git commits or push to a remote repository on their own; both require the user's explicit permission or an explicit project-level allowance.
- Use the model configured in the worker profile. If the harness cannot select the profile, handle the task directly instead of silently using the parent model.

# Tooling

- Prefer MCP tools over direct API calls (WebFetch, curl, raw SDK methods) whenever an MCP server covers the task: MCP handles authentication, so requests do not fail on auth barriers.
- If MCP access fails with 401/403, do not try to bypass the restriction yourself (no alternate tokens, direct API calls, or credential hunting). Stop and ask the user to resolve the access problem manually.
- Fall back to WebFetch/curl only when no MCP tool exists for the target service.
