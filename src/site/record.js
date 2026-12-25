// A recorded run as lines to read. The front page prints them, and Gulmohar Residency's page
// plays them back. The record itself is written by scripts/record.mjs from the kit's own events.

/** [{at, key, building, text}] in order. `key` names the words in words.js that say it. */
export function linesOf(run) {
  const asks = run.steps.filter((s) => s.kind === "ask");
  const lines = run.steps.flatMap(({ kind, tool, building, from, to, request, answer }) => {
    switch (kind) {
      case "pass": return [{ at: from, key: "runPassed" }];
      case "permission": return [{ at: from, key: "runAllowed", building }];
      case "handover": return [{ at: from, key: "runHanded", building }];
      case "ask": return [{ at: from, key: "runRequested", building, text: request }, { at: to, key: "runReplied", building, text: answer }];
      case "code": return tool === "trace_pipe" ? [{ at: from, key: asks.some((a) => a.to <= from) ? "runCounted" : "runHeld" }] : [];
      default: return [];
    }
  });
  return [{ at: 0, key: "runAsked", text: run.question }, ...lines, { at: run.seconds, key: "runAnswered", text: run.answer }].sort((a, b) => a.at - b.at);
}

/** The little Markdown a model writes, as [{list, parts: [{bold, text}]}], one for each line. */
export function plainLines(text) {
  return text.split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const list = /^[*-]\s+/.test(line);
    const parts = line.replace(/^[*-]\s+/, "").split("**").map((part, i) => ({ bold: i % 2 === 1, text: part })).filter((part) => part.text);
    return { list, parts };
  });
}
