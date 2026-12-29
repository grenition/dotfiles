local function setup_herdr(terminal)
  -- Herdr requires direct image transfers and reports a 0x0 pixel size.
  vim.env.SNACKS_SSH = "1"
  local size = terminal.size
  terminal.size = function()
    local dim = size()
    if dim.cell_width == 0 or dim.cell_height == 0 then
      dim.cell_width, dim.cell_height, dim.scale = 8, 17, 1
      dim.width, dim.height = dim.columns * dim.cell_width, dim.rows * dim.cell_height
    end
    return dim
  end
end

local function setup_images(image)
  -- Register SVG after setup so Snacks won't intercept writes to SVG source buffers.
  image.setup()
  table.insert(image.config.formats, "svg")
  vim.api.nvim_create_autocmd("BufReadCmd", {
    group = "snacks.image",
    pattern = "*.svg",
    callback = function(ev)
      local _, _, code = vim.uv.fs_stat(ev.file)
      if code == "ENOENT" then return vim.api.nvim_exec_autocmds("BufNewFile", { buffer = ev.buf }) end
      vim.bo[ev.buf].buftype = "nowrite"
      image.buf.attach(ev.buf)
    end,
  })

  -- Snacks uses the shared PNG header as a cache key and throws on malformed data.
  local decode = image.doc.transforms.data_img
  image.doc.transforms.data_img = function(img)
    local src = img.src
    if pcall(decode, img) then img.content_id = vim.fn.sha256(src) end
  end

  -- ImageMagick's built-in SVG renderer drops some paths.
  if vim.fn.executable "rsvg-convert" == 0 then return end
  local convert = image.convert.convert
  image.convert.convert = function(opts)
    local job = convert(opts)
    local step = job.steps[1]
    if step.name == "convert" and job:ft(job.src) == "svg" then
      step.cmd = { cmd = { cmd = "rsvg-convert", args = { "-o", "{file}", "{src}" } } }
    end
    return job
  end
end

---@type LazySpec
return {
  "folke/snacks.nvim",
  config = function(_, opts)
    local snacks = require "snacks"
    vim.list_extend(snacks.config.image.formats, { "tif", "heif", "ico" })
    snacks.setup(opts)
    if vim.env.ZELLIJ or #vim.api.nvim_list_uis() == 0 then return end
    if vim.env.HC_TERMINAL_ID then setup_herdr(snacks.image.terminal) end
    local ghostty = vim.env.TERM_PROGRAM == "ghostty" or vim.env.GHOSTTY_RESOURCES_DIR
    if vim.env.HC_TERMINAL_ID or ghostty or vim.env.KITTY_WINDOW_ID then setup_images(snacks.image) end
  end,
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
