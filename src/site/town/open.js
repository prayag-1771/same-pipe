// Opens the town in 3D, or as a drawing on computers that cannot draw 3D fast enough. Without
// this check a computer with no graphics card spends all its time on the town, and the rest of
// the page, the assistant included, never gets a turn.

/** True when the browser has a real graphics card to draw with. */
export function fast() {
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
}

/**
 * Calls `use` with the town to show, and again with the drawing if 3D proves too slow later.
 * Both kinds answer the same calls: show, look, follow, ask, ping.
 */
export async function openTown(holder, { use, ...options }) {
  const draw = async (looking) => {
    const { Drawing } = await import("./drawing.js");
    use(new Drawing(holder, { ...options, looking }));
  };
  if (!fast()) {
    await draw("whole");
    return;
  }
  let stage = null;
  try {
    const { Stage } = await import("./stage.js");
    stage = new Stage(holder, { ...options, onSlow: () => { stage.dispose(); draw(stage.looking); } });
    use(stage);
  } catch (error) {
    console.warn("The 3D town could not start, so the page shows it as a drawing", error);
    stage?.dispose();
    await draw("whole");
  }
}
