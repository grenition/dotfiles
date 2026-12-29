---@type LazySpec
return {
  "WhoIsSethDaniel/mason-tool-installer.nvim",
  opts = {
    ensure_installed = {
      -- Language servers
      "lua-language-server",
      "yaml-language-server",
      "gitlab-ci-ls",
      "roslyn-language-server",
      "terraform-ls",
      "ansible-language-server",
      "pyright",
      "gopls",

      -- Linters
      "tflint",
      "ansible-lint",
      "ruff",
      "ast-grep",

      -- Formatters
      "stylua",
      "csharpier",
      "prettier",
      "goimports",

      -- Debuggers
      "debugpy",
      "netcoredbg",
    },
  },
}
