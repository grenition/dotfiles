-- AstroLSP allows you to customize the features in AstroNvim's LSP configuration engine
-- Configuration documentation can be found with `:h astrolsp`
-- NOTE: We highly recommend setting up the Lua Language Server (`:LspInstall lua_ls`)
--       as this provides autocomplete and documentation while editing

---@type LazySpec
return {
  "AstroNvim/astrolsp",
  ---@type AstroLSPOpts
  opts = {
    -- Configuration table of features provided by AstroLSP
    features = {
      codelens = true, -- enable/disable codelens refresh on start
      inlay_hints = false, -- enable/disable inlay hints on start
      semantic_tokens = true, -- enable/disable semantic token highlighting
    },
    -- formatting is handled by conform.nvim (plugins/conform.lua):
    -- astrolsp format_on_save would call vim.lsp.buf.format a second time on save
    formatting = {
      format_on_save = { enabled = false },
    },
    -- enable servers that you already have installed without mason
    servers = {
      -- "pyright"
    },
    -- customize language server configuration passed to `vim.lsp.config`
    -- client specific configuration can also go in `lsp/` in your configuration root (see `:h lsp-config`)
    config = {
      -- ["*"] = { capabilities = {} }, -- modify default LSP client settings such as capabilities
      gitlab_ci_ls = {
        handlers = {
          ["textDocument/publishDiagnostics"] = function(err, result, ctx)
            if result and result.diagnostics then
              result.diagnostics = vim.tbl_filter(
                function(d) return not (d.message or ""):match "^Stage: .+ does not exist%.$" end,
                result.diagnostics
              )
            end

            return vim.lsp.diagnostic.on_publish_diagnostics(err, result, ctx)
          end,
        },
      },

      gopls = { cmd = { "gopls", "-remote=auto", "-remote.listen.timeout=15m" } },
      roslyn_ls = { cmd = { "roslyn-language-server", "--stdio", "--daemon-mode" } },

      yamlls = {
        settings = {
          yaml = {
            customTags = {
              "!reference sequence",
            },
          },
        },
      },
    },
    -- customize how language servers are attached
    handlers = {
      -- a function with the key `*` modifies the default handler, functions takes the server name as the parameter
      -- ["*"] = function(server) vim.lsp.enable(server) end

      -- the key is the server that is being setup with `vim.lsp.config`
      -- rust_analyzer = false, -- setting a handler to false will disable the set up of that language server
    },
    -- Configure buffer local auto commands to add when attaching a language server
    autocmds = {
      -- first key is the `augroup` to add the auto commands to (:h augroup)
      lsp_codelens_refresh = {
        -- Optional condition to create/delete auto command group
        -- can either be a string of a client capability or a function of `fun(client, bufnr): boolean`
        -- condition will be resolved for each client on each execution and if it ever fails for all clients,
        -- the auto commands will be deleted for that buffer
        cond = "textDocument/codeLens",
        -- cond = function(client, bufnr) return client.name == "lua_ls" end,
        -- list of auto commands to set
        {
          -- events to trigger
          event = { "InsertLeave", "BufEnter" },
          -- the rest of the autocmd options (:h nvim_create_autocmd)
          desc = "Refresh codelens (buffer)",
          callback = function(args)
            if require("astrolsp").config.features.codelens then vim.lsp.codelens.enable(true, { bufnr = args.buf }) end
          end,
        },
      },
    },
    -- mappings to be set up on attaching of a language server
    mappings = {
      n = {
        -- formatting is handled by conform.nvim; astrolsp sets this buffer-locally on LspAttach
        -- and would shadow the conform mapping (<Leader>lf with lsp_fallback)
        ["<Leader>lf"] = false,

        -- a `cond` key can provided as the string of a server capability to be required to attach, or a function with `client` and `bufnr` parameters from the `on_attach` that returns a boolean
        gD = { function() vim.lsp.buf.type_definition() end, desc = "Type definition" },
        gu = { function() require("snacks").picker.lsp_references() end, desc = "Usages" },
        gi = {
          function() vim.lsp.buf.implementation() end,
          desc = "Implementation of current symbol",
          cond = "textDocument/implementation",
        },

        -- superseded by gi
        gI = false,

        ["<Leader>k"] = {
          function() vim.lsp.buf.hover() end,
          desc = "Hover info",
          cond = "textDocument/hover",
        },
        ["<Leader>r"] = { function() vim.lsp.buf.rename() end, desc = "Rename symbol" },
        ["<Leader>a"] = { function() vim.lsp.buf.code_action() end, desc = "Code action" },

        ["<Leader>lo"] = {
          function() vim.lsp.buf.code_action { context = { only = { "source.organizeImports" } }, apply = true } end,
          desc = "Organize imports",
        },

        ["<Leader>uY"] = {
          function() require("astrolsp.toggles").buffer_semantic_tokens() end,
          desc = "Toggle LSP semantic highlight (buffer)",
          cond = function(client)
            return client:supports_method "textDocument/semanticTokens/full" and vim.lsp.semantic_tokens ~= nil
          end,
        },
      },
      x = {
        ["<Leader>r"] = {
          "<Esc>`<<Cmd>lua vim.lsp.buf.rename()<CR>",
          desc = "Rename selected symbol",
          cond = "textDocument/rename",
        },
        ["<Leader>a"] = {
          function() vim.lsp.buf.code_action() end,
          desc = "Code action for selection",
          cond = "textDocument/codeAction",
        },
      },
      v = {
        ["<Leader>lf"] = false, -- range formatting via conform (<Leader>lf in visual mode)
      },
    },
    -- A custom `on_attach` function to be run after the default `on_attach` function
    -- takes two parameters `client` and `bufnr`  (`:h lsp-attach`)
    on_attach = function(client, bufnr)
      -- this would disable semanticTokensProvider for all clients
      -- client.server_capabilities.semanticTokensProvider = nil
    end,
  },
}
