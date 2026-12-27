// Starts this building's website. Usage: node server.mjs
// PORT=8080 changes the port, DATA=folder says where the answers are kept, and LOCAL=1 lets neighbours be on
// this same computer, for trying it out.
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkedBuilding } from "./core/building.js";
import { openHouse } from "./live/house.mjs";

const folder = path.dirname(fileURLToPath(import.meta.url));
const { building, problems } = checkedBuilding(JSON.parse(await readFile(path.join(folder, "building.json"), "utf8")));
if (problems.length) {
  console.error(`building.json needs a change:\n${problems.map((p) => `- ${p.field}: ${p.reason}`).join("\n")}`);
  process.exit(1);
}
const port = Number(process.env.PORT) || 8080;
const house = await openHouse({ building, folder, data: process.env.DATA || path.join(folder, "data"), local: process.env.LOCAL === "1" });
http.createServer(house.handle).listen(port, () => {
  console.log(`${building.name}'s website is running: http://localhost:${port}/`);
  if (building.key) {
    console.log(`The link for your homes, who may answer:  http://localhost:${port}/?key=${building.key}`);
  }
});
