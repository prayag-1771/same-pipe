import { nearKey } from "../core/notes.js";

// Writes one building's agent network. Three agents, each with one job:
// - the desk talks to residents and answers other buildings,
// - the pipe tracer asks the neighbours and works out where the contamination enters,
// - the message keeper writes warnings and letters, and alone may send one.
const text = (s) => `"""\n${s.trim()}\n"""`;
const request = (description) => `{ "type": "object", "properties": { "request": { "type": "string", "description": ${JSON.stringify(description)} } }, "required": ["request"] }`;

export const SAMPLES = [
  "My tap water is yellow and smells. Is it only my home?",
  "Where is contamination entering the pipe, and what do the neighbours say happened there?",
  "क्या आज नल का पानी पीना ठीक है?",
  "Write the letter to the water department.",
  "Send the warning to every home in our building.",
  "Can you test my water or book a plumber?",
];

/** The kit's own safety texts, word for word, with this site's read action filled in. */
export function rulesFrom(template) {
  const rule = (name) => template.match(new RegExp(`"${name}": """\\n([\\s\\S]*?)\\n"""`))[1].replaceAll("website_<read_action>", "website_get_water_status");
  return { grounding_rules: rule("grounding_rules"), partner_rules: rule("partner_rules"), cruse_rules: rule("cruse_rules") };
}

/** `building` is from town.mjs; `partners` is [{id, name, url, tool}]. */
export function networkSource(building, partners, kitRules) {
  const n = building.id;
  const partnerLines = partners.map((p) => `${p.tool} (${p.name})`).join(", ");
  return `# ${building.name}'s assistant. Written by scripts/build.mjs from src/site/network.mjs.
{
    "metadata": {
        "description": "Ask if your tap water is safe today, tell us how your tap looks, and find where contamination enters the pipe.",
        "sample_queries": ${JSON.stringify(SAMPLES)}
    },
    "llm_config": { "model_name": "alibaba/qwen3.8-flash" },
    "max_steps": 12,
    "cruse": { "version": 1 },
    "link_labels": {
${partners.map((p) => `        ${JSON.stringify(p.url)}: ${JSON.stringify(p.name)}`).join(",\n")}
    },
    "commondefs": {
        "replacement_strings": {
            "site_name": ${JSON.stringify(building.name)},
            "site_rules": ${text(`
Never say water is safe to drink: say what homes report and what to do. Counts, chances and causes come only from tool results. Every building and home here is part of a replay in an invented town: say so if asked if it is real. Never ask for a name, flat or phone number, and never say which home answered.
`)},
            "grounding_rules": ${text(kitRules.grounding_rules.replace(/^TODO: .*$/m, "This site cannot test water, say water is safe, book a plumber or a tanker, order a repair, or send anything to the water department."))},
            "partner_rules": ${text(kitRules.partner_rules)},
            "cruse_rules": ${text(kitRules.cruse_rules)}
        }
    },
    "tools": [
        {
            "name": "${n}_desk",
            "function": {
                "description": ${JSON.stringify(`Tells residents of ${building.name} and other buildings how its tap water is, and helps find where contamination enters the shared pipe.`)},
                "parameters": ${request("The question in plain language.")}
            },
            "instructions": ${text(`
You are the assistant on the {site_name} water notice board. You tell people how this building's tap water is, what happened near it, such as digging, drains or tank cleaning, and what to do about dirty water.
{grounding_rules}
{site_rules}
How to work:
- When a visitor says how their own water looks or smells, count it first, then read the building's facts, and tell them what to do now.
- When a visitor says something happened near this building, such as digging, a broken drain or a tank cleaning, note it with website_add_notice.
- For where the contamination enters, who else has it, or what neighbours know, call pipe_tracer at once with the question. It knows which day the page shows, so never ask the visitor for a day.
- To write or send a warning, or write to the water department, ask message_keeper with the language. It cannot see this chat.
- Reply in Hindi to Hindi and in English to English.
- When another building asks, answer only what it asks, from this building's own facts, in two or three plain sentences without a list. When it asks what happened, say everything in happenedNearUs, each with its day, or say that nothing happened. Do not ask pipe_tracer.
- If someone has loose motions with blood, high fever, or a child cannot drink, tell them to see a doctor today before anything else.
- When someone wants a repair, a test or a plumber, say this site cannot do it and offer the letter to the department.
{cruse_rules}
`)},
            "allow": { "to_upstream": { "sly_data": [${JSON.stringify(nearKey(n))}] } },
            "tools": ["website_get_water_status", "website_report_my_tap", "website_add_notice", "website_show_day", "pipe_tracer", "message_keeper"]
        },
        {
            "name": "pipe_tracer",
            "function": {
                "description": "Works out where contamination enters the pipe and asks neighbouring buildings what happened near them. It cannot see the chat.",
                "parameters": ${request("What to find out.")}
            },
            "instructions": ${text(`
You find where contamination enters the water pipe for the {site_name} assistant. Your answer goes to that assistant, not to the visitor.
{grounding_rules}
{site_rules}
How to work, in this order:
1. Call website_trace_pipe.
2. If it says neighbours have not been asked yet, call each neighbour's tool with the request it gives. That is your job: never tell anyone to ask a neighbour, and never ask for permission, because the page does that. If the neighbour declines or does not answer, go on.
3. After the neighbours' answers, call website_trace_pipe again. Now it gives the numbers, with the neighbours' answers counted in. They come only from it. Never work out your own.
4. Then answer in the short sentences its nowAnswer asks for. What a neighbour told is in neighboursSaid, beside its name: never give it to another building. Never name a pipe or a cause that pointsTo does not name.
Your partners are ${partnerLines}. If website_trace_pipe names none, ask one only when its answer could help.
{partner_rules}
Do not call render_cruse.
`)},
            "allow": { "from_downstream": { "sly_data": ${JSON.stringify(partners.map((p) => nearKey(p.id)))} } },
            "tools": ["website_trace_pipe", "website_get_water_status"${partners.map((p) => `, ${JSON.stringify(p.url)}`).join("")}]
        },
        {
            "name": "message_keeper",
            "function": {
                "description": "Writes the warning for this building's homes or the letter to the water department, and sends the warning when the visitor asked to send it. It cannot see the chat.",
                "parameters": ${request("Which message, for homes or the department, the language, and whether the visitor asked to send it.")}
            },
            "instructions": ${text(`
You write and send messages for the {site_name} assistant. Your answer goes to that assistant, not to the visitor.
{grounding_rules}
{site_rules}
How to work:
- To write: call website_write_message and return its text word for word. Never write your own warning or letter.
- To send: only if the request says the visitor asked to send it. Call website_get_water_status, then website_send_to_homes with its advice. The browser asks the visitor to confirm.
- The letter to the department is never sent from here. The visitor copies it.
Do not call render_cruse.
`)},
            "tools": ["website_write_message", "website_get_water_status", "website_send_to_homes"]
        }
    ]
}
`;
}

export function manifest(building, partners) {
  const network = `${building.id}_water`;
  const front = `${building.id}_desk`;
  return {
    brand: `${building.name} water desk`,
    networks: [{
      name: network, front_man: front, hocon: `./${network}.network.json`,
      description: "Ask if your tap water is safe today, tell us how your tap looks, and find where contamination enters the pipe.",
      tags: ["agentified-website", "water", "neighbourhood"], sample_queries: SAMPLES,
    }],
    llm_router: { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" },
    allowed_peers: [...new Set(partners.map((p) => new URL(p.url).origin))],
    peer_policy: { mode: "closed", deny_origins: [], note: "Asks only the neighbouring buildings in allowed_peers, after the visitor agrees, plus page-local actions." },
    agent_mcp: { protocol: "nsdeploy-agent-mcp/v1", network, front_man: front, available: false, reason: "This is a static bundle; a public MCP facade requires an application host." },
    theme: { primary: "#17384a" },
    linking: { protocol: "nsdeploy-link/v1", exports: [{ network, front_man: front, aliases: [network, front], url: network }], imports: [], link_updates: { mode: "browser-local" } },
    deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
    actions: {
      version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html",
      agentTools: ["get_water_status", "trace_pipe", "report_my_tap", "add_notice", "show_day", "write_message", "send_to_homes"],
    },
  };
}
