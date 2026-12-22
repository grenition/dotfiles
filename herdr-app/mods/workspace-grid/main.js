import { View, div } from "gpui-kit";
import { checking, nextCommand, spaces } from "herdr";
import { Grid } from "./grid.js";

const splits = { "split-right": "right", "split-down": "down" };

export default class WorkspaceGrid extends View {
  init(_, cx) {
    if (checking()) return;
    this.grid = new Grid();
    cx.spawn(async (cx) => {
      for (;;) {
        const action = await nextCommand();
        if (action === "toggle") cx.spawn((cx) => this.grid.toggle(cx));
        else if (Object.hasOwn(splits, action))
          cx.spawn((cx) => this.grid.split(splits[action], cx));
      }
    });
  }

  render(cx) {
    this.grid?.update(spaces(), cx);
    return div();
  }
}
