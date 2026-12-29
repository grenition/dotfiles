---@type LazySpec
return {
  "AstroNvim/astrolsp",
  ---@type AstroLSPOpts
  opts = {
    config = {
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
    -- Conform owns formatting on save, including LSP fallback.
    autocmds = {
      lsp_auto_format = false,
    },
    mappings = {
      n = {
        -- Buffer-local LSP mappings would shadow Conform's global mappings.
        ["<Leader>lf"] = false,
        ["<Leader>uf"] = false,
        ["<Leader>uF"] = false,

        gD = {
          function() vim.lsp.buf.type_definition() end,
          desc = "Type definition",
          cond = "textDocument/typeDefinition",
        },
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
        ["<Leader>lf"] = false,
      },
    },
  },
}
