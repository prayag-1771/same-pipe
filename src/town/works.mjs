// The water department of the invented town, and its own log of the replay: when the valves turned, when somebody there
// pressed "Start the backup supply", and where the crews found each leak. Which valves turn, and which way the water
// goes round, is not in here: the department's website works that out from what the buildings' websites publish
// (src/core/works.js).
// Valves, backup pipes and crews are simulated.

/** `tank` is the tank whose streets have the eight buildings with a website. */
export const WORKS = { id: "waterworks", name: "Motipura Water Works", nameHi: "मोतीपुरा जल विभाग", tank: "tankroad" };

/** `turned` is when the valves turned on a day, and `approved` when the backup supply was started with one click.
 *  `repairs` are the pipes replaced on a day, with the metres from the end nearer the tank at which the crew found
 *  the leak. */
export const LOG = {
  turned: { 3: "06:15", 4: "07:10" },
  approved: { 3: "06:18" },
  repairs: { 4: [{ pipe: "vidyalaya>gulmohar", at: 24 }, { pipe: "lakeview>saikrupa", at: 82 }] },
};
