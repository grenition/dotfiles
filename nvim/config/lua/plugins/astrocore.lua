local selection = require "workspace.selection"

local function selected_text()
  local lines = vim.fn.getregion(vim.fn.getpos "v", vim.fn.getpos ".", { type = vim.fn.mode() })
  return table.concat(lines, "\n")
end

local function grep_selection(all_files)
  local text = selected_text()
  if text == "" then return end
  -- Snacks trims edge whitespace and treats " --" as the start of ripgrep options.
  local pattern = vim.fn.escape(text, [[\.^$|?*+()[]{}-]]):gsub("\n", [[\n]])
  local function escape_whitespace(spaces) return (spaces:gsub("[ \t]", { [" "] = [[\x20]], ["\t"] = [[\t]] })) end
  pattern = pattern:gsub("^[ \t]+", escape_whitespace):gsub("[ \t]+$", escape_whitespace)
  vim.cmd.normal { args = { vim.keycode "<Esc>" }, bang = true }
  require("snacks").picker.grep {
    search = pattern,
    args = text:find "\n" and { "--multiline" } or nil,
    hidden = all_files,
    ignored = all_files,
  }
end

local function find_selected_file()
  local text = selected_text()
  if text:find "\n" then return vim.notify("Select a file name on one line", vim.log.levels.INFO) end
  vim.cmd.normal { args = { vim.keycode "<Esc>" }, bang = true }
  require("snacks").picker.files { pattern = text, hidden = vim.fs.root(vim.fn.getcwd(), ".git") ~= nil }
end

local function replace_selection()
  local text = selected_text()
  if text == "" then return "<Esc>" end
  vim.fn.setreg("/", [[\V\C]] .. vim.fn.escape(text, [[\]]):gsub("\n", [[\n]]))
  return "<Esc>:%s///gc<Left><Left><Left>"
end

---@type LazySpec
return {
  "AstroNvim/astrocore",
  ---@type AstroCoreOpts
  opts = {
    treesitter = { ensure_installed = { "html" } },
    features = {
      large_buf = { size = 1024 * 256, lines = 10000 },
      autopairs = true,
      cmp = true,
      diagnostics = { virtual_text = true, virtual_lines = false },
      highlighturl = true,
      notifications = true,
    },
    diagnostics = {
      virtual_text = true,
      underline = true,
    },
    filetypes = {
      extension = { mdx = "markdown.mdx" },
      filename = {
        [".gitlab-ci.yml"] = "yaml.gitlab",
      },
      pattern = {
        [".*%.gitlab%-ci%.ya?ml"] = { "yaml.gitlab", { priority = 1 } },
        [".*/%.gitlab/ci/.*%.ya?ml"] = { "yaml.gitlab", { priority = 1 } },
        [".*/%.gitlab/workflows/.*%.ya?ml"] = { "yaml.gitlab", { priority = 1 } },
        [".*/roles/[^/]+/tasks/[^/]+%.ya?ml"] = "yaml.ansible",
        [".*/roles/[^/]+/handlers/[^/]+%.ya?ml"] = "yaml.ansible",
        [".*/playbooks/[^/]+%.ya?ml"] = "yaml.ansible",
      },
    },
    options = {
      opt = {
        relativenumber = true,
        number = true,
        spell = false,
        signcolumn = "yes",
        wrap = false,
        scrolloff = 8,
        tabstop = 4,
        shiftwidth = 4,
        softtabstop = 4,
        expandtab = true,
        ignorecase = true,
        smartcase = true,
        incsearch = true,
        mouse = "a",
        splitbelow = true,
        splitright = true,
        clipboard = "unnamedplus",
      },
    },
    autocmds = {
      indent = {
        {
          event = "FileType",
          pattern = {
            "javascript,javascriptreact,typescript,typescriptreact",
            "json,jsonc,html,css,scss,sass,less,xml,yaml,yaml.*",
            "ruby,sh,zsh,terraform,hcl,nix,markdown,markdown.mdx",
          },
          command = "setlocal expandtab tabstop=2 shiftwidth=2 softtabstop=2",
        },
        {
          event = "FileType",
          pattern = "python,c,cpp,objc,objcpp,java,kotlin,cs,rust,php,swift,lua,perl,sql",
          command = "setlocal expandtab tabstop=4 shiftwidth=4 softtabstop=4",
        },
        {
          event = "FileType",
          pattern = "go",
          command = "setlocal noexpandtab tabstop=4 shiftwidth=4 softtabstop=0",
        },
        {
          event = "FileType",
          pattern = "make",
          command = "setlocal noexpandtab tabstop=8 shiftwidth=8 softtabstop=0",
        },
      },
      word_selection = {
        {
          event = "ModeChanged",
          pattern = "v:*",
          callback = function() vim.w.selection_origin = nil end,
        },
      },
      tree_sidebar_close = {
        {
          event = "VimResized",
          desc = "Close the file tree sidebar when the window is narrower than 120 columns",
          callback = function()
            if vim.o.columns >= 120 then return end
            local position = vim.tbl_get(package.loaded, "neo-tree", "config", "window", "position")
            if position then require("neo-tree.command").execute { action = "close", position = position } end
          end,
        },
      },
    },
    mappings = {
      n = {
        ["<Tab>"] = { function() require("astrocore.buffer").nav(vim.v.count1) end, desc = "Next buffer" },
        ["<S-Tab>"] = { function() require("astrocore.buffer").nav(-vim.v.count1) end, desc = "Previous buffer" },

        ["<Leader>bd"] = {
          function()
            require("astroui.status.heirline").buffer_picker(
              function(bufnr) require("astrocore.buffer").close(bufnr) end
            )
          end,
          desc = "Close buffer from tabline",
        },

        -- close buffer on q, Q keeps macro recording
        ["q"] = {
          function()
            if vim.bo.modified and (vim.bo.buftype == "" or vim.bo.buftype == "acwrite") then
              local choice = vim.fn.confirm("Save changes before closing buffer?", "&Yes\n&No\n&Cancel")
              if choice == 0 or choice == 3 then return end
              if choice == 1 then
                local ok, err = pcall(vim.cmd.write)
                if not ok then return vim.notify(err, vim.log.levels.ERROR) end
                if vim.bo.modified then return end
              end
            end
            -- last buffer in tab: quit instead of leaving an untitled buffer
            if #vim.t.bufs > 1 then
              require("astrocore.buffer").close(0, true)
            else
              vim.cmd "quit!"
            end
          end,
          desc = "Close buffer",
        },
        ["Q"] = "q",

        ["<Leader><Leader>"] = {
          function()
            local picker = require("snacks").picker
            picker.explorer {
              layout = { preset = picker.config.get().layout.preset, preview = true },
              jump = { close = true },
            }
          end,
          desc = "File tree (popup)",
        },

        ["gp"] = {
          function() require("neo-tree.command").execute { action = "focus", reveal = true } end,
          desc = "Reveal in file tree",
        },

        ["<Space>"] = "<Nop>",
        ["U"] = "<C-r>",
        ["<C-h>"] = "<C-w>h",
        ["<C-J>"] = { "<C-f>", desc = "Page down" },
        ["<C-K>"] = { "<C-b>", desc = "Page up" },
        ["<C-l>"] = "<C-w>l",
        ["<C-=>"] = "<C-w>=",
        ["<C-+>"] = "<C-w>+",
        ["<C-->"] = "<C-w>-",
        ["<C->>"] = "<C-w>>",
        ["<C-<>"] = "<C-w><",
        ["H"] = "20h",
        ["J"] = "10j",
        ["K"] = "10k",
        ["L"] = "20l",
        [">"] = ">>",
        ["<"] = "<<",
        ["dH"] = '"_d20h',
        ["dJ"] = '"_d10j',
        ["dK"] = '"_d10k',
        ["dL"] = '"_d20l',
        ["d"] = '"_d',
        ["D"] = '"_D',
        ["x"] = '"_x',
        ["X"] = '"_X',
        ["c"] = '"_c',
        ["C"] = '"_C',
        ["<BS>"] = { "<C-o>", desc = "Jump back" },
        ["<S-BS>"] = { "<C-i>", desc = "Jump forward" },

        -- macOS-style movement
        ["<C-Up>"] = "gg",
        ["<C-Down>"] = "G",
        ["<M-Left>"] = "b",
        ["<M-Right>"] = "w",
        ["<C-Left>"] = "b",
        ["<C-Right>"] = "w",
      },
      x = {
        ["<C-J>"] = { "<C-f>", desc = "Page down" },
        ["<C-K>"] = { "<C-b>", desc = "Page up" },
        ["v"] = { selection.expand, desc = "Cycle selection size" },
        ["h"] = selection.motion("h", "b"),
        ["l"] = selection.motion("l", "w"),
        ["j"] = selection.motion("j", "j"),
        ["k"] = selection.motion("k", "k"),
        ["<Left>"] = selection.motion("<Left>", "b"),
        ["<Right>"] = selection.motion("<Right>", "w"),
        ["<Down>"] = selection.motion("<Down>", "j"),
        ["<Up>"] = selection.motion("<Up>", "k"),

        ["fw"] = { function() grep_selection(false) end, desc = "Find selected text in project" },
        ["fW"] = { function() grep_selection(true) end, desc = "Find selected text including ignored files" },
        ["ff"] = { find_selected_file, desc = "Find file by selected name" },
        ["fr"] = { replace_selection, expr = true, desc = "Replace selected text in buffer" },

        ["<Tab>"] = { function() require("astrocore.buffer").nav(vim.v.count1) end, desc = "Next buffer" },
        ["<S-Tab>"] = { function() require("astrocore.buffer").nav(-vim.v.count1) end, desc = "Previous buffer" },

        ["q"] = "<Esc>",

        ["<LeftRelease>"] = "ygv",
        ["H"] = "20h",
        ["J"] = "10j",
        ["K"] = "10k",
        ["L"] = "20l",
        ["<"] = "<gv",
        [">"] = ">gv",
        ["d"] = '"_d',
        ["D"] = '"_D',
        ["c"] = '"_c',
        ["C"] = '"_C',
        ["p"] = "P",

        -- macOS-style movement
        ["<M-Left>"] = "b",
        ["<M-Right>"] = "w",
        ["<C-Left>"] = "b",
        ["<C-Right>"] = "w",
      },
      i = {
        -- macOS-style editing
        ["<M-BS>"] = { "<C-w>", desc = "Delete previous word" },
        ["<C-BS>"] = { "<C-w>", desc = "Delete previous word" },
        ["<C-h>"] = { "<C-w>", desc = "Delete previous word" },
        ["<M-Left>"] = { "<C-Left>", desc = "Previous word" },
        ["<M-b>"] = { "<C-Left>", desc = "Previous word" },
        ["<M-Right>"] = { "<C-Right>", desc = "Next word" },
        ["<M-f>"] = { "<C-Right>", desc = "Next word" },
        ["<M-Up>"] = { "<C-o>gk", desc = "Display line up" },
        ["<M-Down>"] = { "<C-o>gj", desc = "Display line down" },
        ["<C-Up>"] = { "<C-o>gg", desc = "First line" },
        ["<C-Down>"] = { "<C-o>G", desc = "Last line" },
      },
    },
  },
}
