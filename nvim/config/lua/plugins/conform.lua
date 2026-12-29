local function format()
  local mode = vim.fn.mode()
  local range
  -- StyLua needs the byte after the last selected character.
  if vim.bo.filetype == "lua" and (mode == "v" or mode == "V") then
    local region = vim.fn.getregionpos(vim.fn.getpos "v", vim.fn.getpos ".", { type = mode })
    local first, last = region[1][1], region[#region][2]
    range = { start = { first[2], math.max(first[3] - 1, 0) }, ["end"] = { last[2], last[3] } }
  end
  require("conform").format { async = true, range = range }
end

---@type LazySpec
return {
  "stevearc/conform.nvim",
  event = { "BufReadPre", "BufNewFile" },
  cmd = { "ConformInfo" },
  keys = {
    {
      "<Leader>lf",
      format,
      desc = "Format buffer",
      mode = { "n", "v" },
    },
    {
      "<Leader>uf",
      function()
        vim.b.disable_autoformat = not vim.b.disable_autoformat
        vim.notify("Buffer autoformatting " .. (vim.b.disable_autoformat and "off" or "on"))
      end,
      desc = "Toggle autoformatting (buffer)",
    },
    {
      "<Leader>uF",
      function()
        vim.g.disable_autoformat = not vim.g.disable_autoformat
        vim.notify("Global autoformatting " .. (vim.g.disable_autoformat and "off" or "on"))
      end,
      desc = "Toggle autoformatting (global)",
    },
  },
  opts = {
    default_format_opts = { timeout_ms = 3000, lsp_format = "fallback" },
    formatters = {
      prettier = { append_args = { "--ignore-unknown" } },
    },
    format_on_save = function(bufnr)
      if vim.g.disable_autoformat or vim.b[bufnr].disable_autoformat then return end
      if vim.bo[bufnr].filetype == "cs" then return end
      return {}
    end,
    formatters_by_ft = {
      lua = { "stylua" },
      go = { "goimports", "gofmt" },
      python = { "ruff_format" },
      cs = { "csharpier" },
      javascript = { "prettier" },
      typescript = { "prettier" },
      javascriptreact = { "prettier" },
      typescriptreact = { "prettier" },
      html = { "prettier" },
      css = { "prettier" },
      scss = { "prettier" },
      json = { "prettier" },
      jsonc = { "prettier" },
      yaml = { "prettier" },
      markdown = { "prettier" },
      graphql = { "prettier" },
      handlebars = { "prettier" },
    },
  },
}
