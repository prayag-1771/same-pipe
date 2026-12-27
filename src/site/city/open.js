// Opens the city in 3D, or as a drawing on computers that cannot draw 3D fast enough.
import { fast } from "../town/open.js";

/** Calls `use` with the city to show, and again with the drawing if 3D proves too slow later. Both answer the same calls. */
export async function openCity(holder, plan, { use, ...options }) {
  const draw = async (looking) => {
    const { CityDrawing } = await import("./drawing.js");
    use(new CityDrawing(holder, plan, { ...options, looking }));
  };
  if (!fast()) {
    await draw("whole");
    return;
  }
  let stage = null;
  try {
    const { CityStage } = await import("./stage.js");
    stage = new CityStage(holder, plan, { ...options, onSlow: () => { stage.dispose(); draw(stage.looking); } });
    use(stage);
  } catch (error) {
    console.warn("The 3D city could not start, so the page shows it as a drawing", error);
    stage?.dispose();
    await draw("whole");
  }
}
