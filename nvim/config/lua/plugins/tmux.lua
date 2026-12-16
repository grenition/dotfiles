local function navigate(key, direction, command)
  if vim.env.TMUX or not vim.env.HERDR_PANE_ID then
    vim.cmd[command]()
    return
  end

  local previous_window = vim.api.nvim_get_current_win()
  vim.cmd.wincmd(key)
  if vim.api.nvim_get_current_win() == previous_window then
    vim.system({ "herdr", "pane", "focus", "--current", "--direction", direction })
  end
end

---@type LazySpec
return {
  "christoomey/vim-tmux-navigator",
  init = function()
    vim.g.tmux_navigator_no_mappings = 1
  end,
  cmd = {
    "TmuxNavigateLeft",
    "TmuxNavigateDown",
    "TmuxNavigateUp",
    "TmuxNavigateRight",
  },
  keys = {
    { "<M-h>", function() navigate("h", "left", "TmuxNavigateLeft") end },
    { "<M-j>", function() navigate("j", "down", "TmuxNavigateDown") end },
    { "<M-k>", function() navigate("k", "up", "TmuxNavigateUp") end },
    { "<M-l>", function() navigate("l", "right", "TmuxNavigateRight") end },
  },
}

