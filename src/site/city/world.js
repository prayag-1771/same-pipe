// The big city as the page uses it: its data, its network of pipes, where everything stands, and the calculations.
import city from "../../city/city.json";
import drawn from "../../city/drawn.json";
import { ready } from "../../core/backup.js";
import { layCity } from "./plan.js";

export { cutOff, pieceOf, pressures, supply } from "../../core/backup.js";
export { TOO_CLOSE, causesOf, drawLeak, risk } from "../../core/causes.js";
export { THIS_YEAR } from "../../core/pressure.js";
export { rescue } from "../../core/rescue.js";
export { CASES, CAUSE_TAGS, LINE, calmView, framesOf, inShort, many, namesIn, one, pipesPlan, plannedPipes, thingToBuild, whole } from "./play.js";
export { city };
export const net = ready(city);
export const plan = layCity(city, drawn);
