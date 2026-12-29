---@type LazySpec
return {
  "folke/snacks.nvim",
  opts = {
    image = {
      enabled = true,
      doc = { enabled = true, inline = true },
    },
    indent = {
      enabled = true,
      indent = { char = "·" },
      scope = { char = "·" },
    },
    scroll = {
      enabled = true,
      animate = {
        duration = { step = 10, total = 150 },
        easing = "linear",
      },
    },
    picker = {
      sources = {
        explorer = { hidden = true },
      },
      win = {
        input = {
          keys = {
            ["<Esc>"] = { "close", mode = { "i", "n" } },
            ["q"] = { "close", mode = { "i", "n" } },
            ["j"] = { "list_down", mode = { "i", "n" } },
            ["k"] = { "list_up", mode = { "i", "n" } },
          },
        },
      },
    },
  },
}
