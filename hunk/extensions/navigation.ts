import type { HunkExtensionAPI } from "hunkdiff/extension";

export default function (hunk: HunkExtensionAPI) {
  const motions = [
    ["H", "scrollCodeLeft", 20, "Scroll left"],
    ["J", "stepDown", 10, "Move down"],
    ["K", "stepUp", 10, "Move up"],
    ["L", "scrollCodeRight", 20, "Scroll right"],
  ] as const;

  for (const [key, id, count, title] of motions) {
    hunk.registerCommand({ id, key, title: `${title} by ${count}` }, (ctx) => {
      ctx.commands.execute(`hunk.review.${id}`, { count });
    });
  }
}
