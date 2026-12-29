// A recorded run of the assistants: as lines to read on the case page, and as the talk that a building's page plays when
// no language model answers. The record itself is written by scripts/record.mjs from the kit's own events.

/** [{at, key, building, text}] in order. `key` names the sentence that says it. */
export function linesOf(run) {
  const asks = run.steps.filter((s) => s.kind === "ask");
  const lines = run.steps.flatMap(({ kind, agent, tool, building, from, to, request, answer }) => {
    switch (kind) {
      case "pass": return [{ at: from, key: "passed" }];
      case "permission": return [{ at: from, key: "allowed", building }];
      case "handover": return [{ at: from, key: "handed", building }];
      case "ask": return [{ at: from, key: "requested", building, text: request }, { at: to, key: "replied", building, text: answer }];
      case "code": return tool === "trace_pipe" ? [{ at: from, key: asks.some((a) => a.to <= from) ? "counted" : "held" }] : tool === "look_in_our_book" ? [{ at: from, key: "looked", building: /_desk$/.test(agent) ? agent.replace(/_desk$/, "") : run.by }] : [];
      default: return [];
    }
  });
  return [{ at: 0, key: "asked", text: run.question }, ...lines, { at: run.seconds, key: "answered", text: run.answer }].sort((a, b) => a.at - b.at);
}

/** Only what the assistants of two buildings said to each other: [{at, kind: "ask" | "look" | "say", site, text?}]. */
export const talkIn = (run) => linesOf(run).flatMap(({ at, key, building, text }) => {
  const kind = { requested: "ask", looked: "look", replied: "say" }[key];
  return kind ? [{ at, kind, site: building, ...(text && { text }) }] : [];
});

/** A model's id as people write its name: "gemini-3.5-flash-lite" is "Gemini 3.5 Flash-Lite". */
export function modelName(id) {
  const [name, version, ...kind] = id.replace(/^.*\//, "").split("-").map((part) => part.replace(/^[a-z]/, (c) => c.toUpperCase()));
  return [name, version, kind.join("-")].filter(Boolean).join(" ");
}

/** The little Markdown a model writes, as [{list, parts: [{bold, text}]}], one for each line. */
export function plainLines(text) {
  return text.split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const list = /^[*-]\s+/.test(line);
    const parts = line.replace(/^[*-]\s+/, "").split("**").map((part, i) => ({ bold: i % 2 === 1, text: part })).filter((part) => part.text);
    return { list, parts };
  });
}
