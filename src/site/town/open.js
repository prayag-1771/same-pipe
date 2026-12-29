// Opens the town in 3D, or as a drawing on computers that cannot draw 3D fast enough. Without
// this check a computer with no graphics card spends all its time on the town, and the rest of
// the page, the assistant included, never gets a turn.

/** What the model is drawn on, or null when the browser has no real graphics card for it. The browser takes long to make
 *  one, so this is no mere test: the model uses the very same. */
export const surfaceFor3D = () => document.createElement("canvas").getContext("webgl2", { powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });

/**
 * Calls `use` with the town to show, and again with the drawing if 3D proves too slow later.
 * Both kinds answer the same calls: show, look, follow, ask, ping.
 */
export async function openTown(holder, { use, ...options }) {
  const draw = async (looking) => {
    const { Drawing } = await import("./drawing.js");
    use(new Drawing(holder, { ...options, looking }));
    holder.classList.add("drawn");
  };
  const surface = surfaceFor3D();
  if (!surface) {
    await draw("whole");
    return;
  }
  let stage = null;
  try {
    const { Stage } = await import("./stage.js");
    stage = new Stage(holder, { ...options, surface, onSlow: () => { stage.dispose(); draw(stage.looking); } });
    use(stage);
    stage.prepare();
  } catch (error) {
    console.warn("The 3D town could not start, so the page shows it as a drawing", error);
    stage?.dispose();
    await draw("whole");
  }
}
