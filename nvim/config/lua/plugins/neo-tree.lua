---@type LazySpec
return {
  "nvim-neo-tree/neo-tree.nvim",
  opts = {
    event_handlers = {
      {
        event = "neo_tree_preview_before_render",
        handler = function(ev)
          if not ev.preview.config.use_float then return end
          local image, buf = Snacks.image, ev.preview.bufnr
          image.placement.clean(buf)
          local path = vim.api.nvim_buf_get_name(ev.bufnr)
          if not image.supports(path) then return end
          vim.bo[buf].bufhidden = "wipe"
          -- Inline mode avoids a stale spinner when Neo-tree reuses the preview buffer.
          local win = vim.fn.getwininfo(ev.preview.winid)[1]
          image.placement.new(buf, path, { inline = true, width = win.width - win.textoff, height = win.height - 1 })
          return { handled = true }
        end,
      },
    },
    source_selector = {
      winbar = false,
      separator = "",
      sources = {
        { source = "filesystem", display_name = "Files" },
        { source = "buffers", display_name = "Buffers" },
        { source = "git_status", display_name = "Git" },
      },
    },
    default_component_configs = {
      symlink_target = { enabled = true },
      file_size = { enabled = false },
      type = { enabled = false },
      last_modified = { enabled = false },
      created = { enabled = false },
    },
    filesystem = {
      cwd_target = { current = "tab" },
      filtered_items = {
        hide_dotfiles = false,
      },
      window = {
        mappings = {
          -- both spellings override the default "<esc>" = "cancel"
          ["<Esc>"] = { function() vim.cmd.wincmd "p" end, desc = "Jump back to code" },
          ["<esc>"] = { function() vim.cmd.wincmd "p" end, desc = "Jump back to code" },
        },
      },
    },
    buffers = {
      window = {
        mappings = {
          ["<Esc>"] = { function() vim.cmd.wincmd "p" end, desc = "Jump back to code" },
          ["<esc>"] = { function() vim.cmd.wincmd "p" end, desc = "Jump back to code" },
        },
      },
    },
    git_status = {
      window = {
        mappings = {
          ["<Esc>"] = { function() vim.cmd.wincmd "p" end, desc = "Jump back to code" },
          ["<esc>"] = { function() vim.cmd.wincmd "p" end, desc = "Jump back to code" },
        },
      },
    },
  },
}
