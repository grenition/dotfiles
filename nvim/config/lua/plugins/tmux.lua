local function navigate(direction)
  if vim.fn.getcmdwintype() ~= "" then return end
  local current = vim.api.nvim_get_current_win()
  vim.cmd["TmuxNavigate" .. direction]()
  if vim.env.TMUX or not vim.env.HC_TERMINAL_ID or vim.api.nvim_get_current_win() ~= current then return end
  if vim.env.HC_SESSION and vim.env.HC_SESSION ~= "default" and not vim.env.HERDR_APP_HOME then return end
  if vim.fn.executable "herdr-app" == 1 then
    vim.system { "herdr-app", "do", "pane.go", "--direction", direction:lower() }
  end
end

---@type LazySpec
return {
  "christoomey/vim-tmux-navigator",
  init = function() vim.g.tmux_navigator_no_mappings = 1 end,
  cmd = {
    "TmuxNavigateLeft",
    "TmuxNavigateDown",
    "TmuxNavigateUp",
    "TmuxNavigateRight",
  },
  keys = {
    { "<M-h>", function() navigate "Left" end },
    { "<M-j>", function() navigate "Down" end },
    { "<M-k>", function() navigate "Up" end },
    { "<M-l>", function() navigate "Right" end },
  },
}
