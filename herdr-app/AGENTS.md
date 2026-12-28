# How to change the Herdr.app configuration

These rules apply to `herdr-app/`. This directory contains user settings and mods, not the source code for Herdr.app or Herdr Core.

## When to stop {#when-to-stop}

**If a task is difficult to accomplish with Herdr’s built-in features, stop before writing code, even if the user suggested the idea.** A feature request does not imply approval of a workaround. If you discover a limitation during implementation, stop adding code.

First, check the settings, commands, mod APIs, and examples in the installed version. Then briefly explain the following to the user:

1. **Limitation.** What can Herdr do, and what’s missing for the requested behavior? Cite a command, type, or example. Distinguish verified facts from assumptions.
2. **Effort.** Give separate rough estimates in hours or days for a prototype and a complete solution. Explain what you’ll need to test and maintain with each Herdr update. If you don’t have enough information, identify the main unknown and how to investigate it.
3. **Scalability.** Explain what happens each time the user presses a key, the interface redraws, or a pane opens. Estimate how rapid switching and a growing number of sessions affect process count, data volume, and latency. Don’t present calculations as measurements.
4. **Options.** Suggest the simplest built-in option and explain its limitations. If the exact behavior requires changes to Herdr itself, say so directly. Explain when it’s better to leave things as they are.

**Wait for the user to explicitly choose an option.** Until then, limit your investigation to read-only operations. Don’t install dependencies, change the active layout, or run experiments in the user’s terminals.

For example, a color preview needs to show the terminal screen without taking focus or resizing the original terminal. If that requires launching an external emulator and redrawing the cells every time the selection moves in the list, stop. Agree on a trade-off with the user rather than replacing one emulator with another.

## Project map {#project-map}

All paths below are relative to `herdr-app/`.

* `settings.json` defines application-wide settings. `keys.json` maps keyboard shortcuts to commands and contexts.
* `layouts/workspace.json` defines the sidebar, header, tabs, and workspace. The `controller` and `grid` blocks intentionally have a width of `0`: they handle commands without a visible interface.
* `mods/workspace/main.js` handles navigation and scrolling. `popup.js` opens temporary terminals and pins them to the layout.
* `mods/workspace-spaces/` renders the **Agents** and **Spaces** pickers. Outside the search field, `Shift+H/K` moves up ten rows and `Shift+J/L` moves down ten rows.
  Keep **Spaces** compact, with the sidebar’s colored avatars and no preview. Show non-default branches instead of full paths, but keep paths searchable.
  When **Agents** opens, select the current agent or the first row. Use the sidebar’s **Pinned**, **Needs you**, **Done**, **Working**, and **Idle** sections. Hide empty sections and show the most recent status changes first within each section. Keep families together and update indicators without regrouping while the window is open.
* `mods/workspace-tabs/` renders the tabs and grid indicator. `mods/workspace-grid/` handles pane splitting and alignment. The grid is enabled by default and can be disabled per tab.
* `tests/herdr.js` mocks the Herdr and GPUI APIs for Node.js tests. The tests in `tests/test_*.mjs` cover mods and layout logic.

To trace what a shortcut does, start with `keys.json`. `Opt+A` opens **Agents** via `mod.open` and uses the settings in `mod.json`. `Opt+S` and `Ctrl+Shift+S` open **Spaces** via the `workspace` controller’s `openOverlay`. `Cmd+P` opens Herdr’s built-in picker.

## Installation and verification {#verification}

`setup-herdr-app.sh` creates symbolic links to settings, keybindings, layouts, and mod directories. Edit the files in the repository. The script respects `HERDR_APP_HOME` and `XDG_CONFIG_HOME`. Don’t run it for routine checks: it can replace existing directories. Installing a layout does not activate it.

By default, the reference material for the installed version is in `~/.config/herdr-app/`: `AGENTS.md`, `herdr.d.ts`, `gpui-kit.d.ts`, and the built-in mods in `mods/`. Don’t confuse this reference material with the repository instructions.

Run the tests from the repository root:

```sh
node --test herdr-app/tests/*.mjs
```

To check a mod, pass its directory to the command. For example:

```sh
herdr-app check herdr-app/mods/workspace-spaces
herdr-app status
```

`check` runs `init()`. Use `checking()` to guard operations that have side effects. Tests with mocked APIs and an empty error list don’t guarantee that the interface looks right. Report separately what you verified in the app. Ask for permission before taking a screenshot of the window: it shows the text in the user’s terminals.
