---@type LazySpec
return {
  "MeanderingProgrammer/render-markdown.nvim",
  ft = "markdown",
  keys = {
    { "<Leader>um", "<cmd>RenderMarkdown toggle<CR>", desc = "Toggle Markdown rendering" },
  },
  opts = {},
}
