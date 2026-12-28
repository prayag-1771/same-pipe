import { nearKey } from "../core/notes.js";
import { TRY_OUT } from "../core/round.js";

// Writes one building's agent network. Three agents, each with one job:
// - the desk talks to residents and answers other buildings,
// - the pipe tracer asks the neighbours and works out where the contamination enters,
// - the message keeper writes warnings and letters, and alone may send one.
const text = (s) => `"""\n${s.trim()}\n"""`;
/** An agent that asks other websites hands down which try-out the page is in, and nothing else. */
const HANDS_DOWN = `"to_downstream": { "sly_data": [${JSON.stringify(TRY_OUT)}] }`;
const request = (description) => `{ "type": "object", "properties": { "request": { "type": "string", "description": ${JSON.stringify(description)} } }, "required": ["request"] }`;

export const SAMPLES = [
  "My tap water is yellow and smells. Is it only my home?",
  "Where is contamination entering the pipe, and what do the neighbours say happened there?",
  "क्या आज नल का पानी पीना ठीक है?",
  "Write the letter to the water department.",
  "Send the warning to every home in our building.",
  "Can you test my water or book a plumber?",
];

const LIVE_SAMPLES = SAMPLES.filter((s) => !s.startsWith("Send"));

/** The kit's own safety texts, word for word, with the site's read action filled in. */
export function rulesFrom(template, readAction = "website_get_water_status") {
  const rule = (name) => template.match(new RegExp(`"${name}": """\\n([\\s\\S]*?)\\n"""`))[1].replaceAll("website_<read_action>", readAction);
  return { grounding_rules: rule("grounding_rules"), partner_rules: rule("partner_rules"), cruse_rules: rule("cruse_rules") };
}

/**
 * `building` is from town.mjs; `partners` is [{id, name, url, tool}], and `department` is the water department's assistant
 * in the same shape. `live` is for a real building's own website: its answers are real, it cannot message the homes by
 * itself, and no department has an assistant for it to ask.
 */
export function networkSource(building, partners, kitRules, { live = false, department = null } = {}) {
  const n = building.id;
  const samples = live ? LIVE_SAMPLES : SAMPLES;
  const world = live
    ? "The answers come from this building's own residents. If no other building has answered, say that the pipe cannot be told from this building's own tank yet."
    : "Every building and home here is part of a replay in an invented town: say so if asked if it is real.";
  const partnerLines = partners.map((p) => `${p.tool} (${p.name})`).join(", ");
  return `# ${building.name}'s assistant. Written by scripts/build.mjs from src/site/network.mjs.
{
    "metadata": {
        "description": "Ask if your tap water is safe today, tell us how your tap looks, and find where contamination enters the pipe.",
        "sample_queries": ${JSON.stringify(samples)}
    },
    "llm_config": { "model_name": "alibaba/qwen3.8-flash" },
    "max_steps": 12,
    "cruse": { "version": 1 },
    "link_labels": {
${[...partners, department].filter(Boolean).map((p) => `        ${JSON.stringify(p.url)}: ${JSON.stringify(p.name)}`).join(",\n")}
    },
    "commondefs": {
        "replacement_strings": {
            "site_name": ${JSON.stringify(building.name)},
            "site_rules": ${text(`
Never say water is safe to drink: say what homes report and what to do. Counts, chances and causes come only from tool results. ${world} Never ask for a name, flat or phone number, and never say which home answered.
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
You are the assistant on the {site_name} water notice board: how this building's tap water is, and what to do.
{grounding_rules}
{site_rules}
How to work:
- When a visitor says how their water looks or smells, first count it with website_report_my_tap. Yellow, brown, black or smelly (पीला, गंदा, बदबू) is dirty: never ask whether it is. If the result names neighboursWhoMayKnowWhy, call pipe_tracer too. Then say in short how many homes say the same, what other websites answered, doNow, where contamination enters, by when to close the tank valve, and that the warning for the homes ${live ? "can be shared from the page" : "waits for their yes"}.
- The page then asks all other websites itself. Who answered, what followed: whatHappenedByItself in website_get_water_status. If anotherBuildingAsked says nobody here answered, ask how the gate tap looks and count it with gate true.
- When water comes: todaysWater in website_get_water_status.
${department ? `- For a closed pipe, or where to get drinking water: fromTheWaterDepartment in website_get_water_status. To have the department asked, call pipe_tracer with "Ask the water department:" and the question.
` : ""}- For where contamination enters, who else has it or what neighbours know, call pipe_tracer at once with the question.
- For a warning, the caretaker's message or the letter to the department, call message_keeper at once and ask nothing back. It cannot see this chat.
- Reply in Hindi to Hindi and in English to English. Ask pipe_tracer and message_keeper in English; never name them to a visitor.
- When another building asks, answer only that, from this building's own facts, in two or three plain sentences, no list. If it asks what happened, say everything in happenedNearUs, each with its day, or that nothing happened. Do not ask pipe_tracer.
- For loose motions with blood, high fever, or a child who cannot drink: tell them to see a doctor today first.
- For a repair or plumber, offer the letter.
{cruse_rules}
`)},
            "allow": { "to_upstream": { "sly_data": [${JSON.stringify(nearKey(n))}] } },
            "tools": ["website_get_water_status", "website_report_my_tap", "website_water_has_come", "website_add_notice", "website_show_day", "pipe_tracer", "message_keeper"]
        },
        {
            "name": "pipe_tracer",
            "function": {
                "description": "Works out where contamination enters the pipe and asks neighbouring buildings what happened near them${department ? ", or the water department about its valves" : ""}. It cannot see the chat.",
                "parameters": ${request("What to find out.")}
            },
            "instructions": ${text(`
You find where contamination enters the water pipe for the {site_name} assistant. Your answer goes to that assistant, not to the visitor.
{grounding_rules}
{site_rules}
${department ? `If the request begins with "Ask the water department", call only ${department.tool} (${department.name}) with the question and the day from website_get_water_status, and pass on what it said. For everything else:
` : ""}How to work, in this order:
1. Call website_trace_pipe.
2. If it says neighbours have not been asked yet, call each neighbour's tool with the request it gives. That is your job: never tell anyone to ask a neighbour, and never ask for permission, because the page does that. If the neighbour declines or does not answer, go on.
3. After the neighbours' answers, call website_trace_pipe again. Now it gives the numbers, with the neighbours' answers counted in. They come only from it. Never work out your own.
4. Then answer in the short sentences its nowAnswer asks for. What a neighbour told is in neighboursSaid, beside its name: never give it to another building. Never name a pipe or a cause that pointsTo does not name.
${partners.length ? `Your partners are ${partnerLines}. If website_trace_pipe names none, ask one only when its answer could help.` : "No neighbouring building has a website of this kind yet, so there is nobody to ask."}
{partner_rules}
Do not call render_cruse.
`)},
            "allow": { ${live ? "" : `${HANDS_DOWN}, `}"from_downstream": { "sly_data": ${JSON.stringify(partners.map((p) => nearKey(p.id)))} } },
            "tools": ["website_trace_pipe", "website_get_water_status"${[...partners, department].filter(Boolean).map((p) => `, ${JSON.stringify(p.url)}`).join("")}]
        },
        {
            "name": "message_keeper",
            "function": {
                "description": "Writes the warning for this building's homes, the caretaker's message about the tank valve, or the letter to the water department${live ? "" : ", and sends the warning when the visitor asked to send it"}. It cannot see the chat.",
                "parameters": ${request(`For example: Write the letter to the department. Or: Write the warning for the homes in Hindi.${live ? "" : " Say 'the visitor asked to send it' only if they did."}`)}
            },
            "instructions": ${text(`
You write ${live ? "" : "and send "}messages for the {site_name} assistant. Your answer goes to that assistant, not to the visitor.
{grounding_rules}
{site_rules}
How to work:
- To write: call website_write_message and return its text word for word. Never write your own warning or letter.
${live ? "- This page cannot send anything. Say that the visitor can share the warning with the WhatsApp button on the page." : "- To send: only if the request says the visitor asked to send it. Call website_get_water_status, then website_send_to_homes with its advice. The browser asks the visitor to confirm."}
- The letter to the department is never sent from here. The visitor copies it.
Do not call render_cruse.
`)},
            "tools": ["website_write_message", "website_get_water_status"${live ? "" : `, "website_send_to_homes"`}]
        }
    ]
}
`;
}

/** A building's manifest. */
export const manifest = (building, partners, { live = false, department = null } = {}) => manifestOf({
  brand: `${building.name} water desk`, network: `${building.id}_water`, front: `${building.id}_desk`, partners: [...partners, department].filter(Boolean), samples: live ? LIVE_SAMPLES : SAMPLES,
  description: "Ask if your tap water is safe today, tell us how your tap looks, and find where contamination enters the pipe.",
  policy: `Asks only the neighbouring buildings${department ? " and the water department" : ""} in allowed_peers, after the visitor agrees, plus page-local actions.`,
  tools: ["get_water_status", "trace_pipe", "report_my_tap", "water_has_come", "add_notice", "show_day", "write_message", ...(live ? [] : ["send_to_homes"])],
});

function manifestOf({ brand, network, front, partners, samples, description, policy, tools }) {
  return {
    brand,
    networks: [{
      name: network, front_man: front, hocon: `./${network}.network.json`, description,
      tags: ["agentified-website", "water", "neighbourhood"], sample_queries: samples,
    }],
    llm_router: { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" },
    allowed_peers: [...new Set(partners.map((p) => new URL(p.url).origin))],
    peer_policy: { mode: "closed", deny_origins: [], note: policy },
    agent_mcp: { protocol: "nsdeploy-agent-mcp/v1", network, front_man: front, available: false, reason: "This is a static bundle; a public MCP facade requires an application host." },
    theme: { primary: "#22604a" },
    linking: { protocol: "nsdeploy-link/v1", exports: [{ network, front_man: front, aliases: [network, front], url: network }], imports: [], link_updates: { mode: "browser-local" } },
    deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
    actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: tools },
  };
}

/** The agent that asks the buildings' own assistants, for the front page's guide and for the department's desk. */
const buildingCaller = ({ partners, department = null, asker, reads }) => `{
            "name": "building_caller",
            "function": {
                "description": "Asks one building's own assistant, on that building's website, about its water or what happened near it${department ? ", or the water department's assistant about its valves" : ""}. It cannot see the chat.",
                "parameters": ${request(`The building's name${department ? ", or the water department," : ""} and what to ask it.`)}
            },
            "instructions": ${text(`
You ask the buildings' own assistants for the {site_name} ${asker}. Your answer goes to that ${asker}, not to the visitor.
{grounding_rules}
{site_rules}
How to work, in this order:
1. Call the tool of the building that the request names, before you write anything. Give it the question in plain words, with the day if the request has one. Never offer to ask and never ask for permission, because the page does that. The buildings' tools are ${partners.map((p) => `${p.tool} (${p.name})`).join(", ")}.${department ? ` The water department's tool is ${department.tool} (${department.name}): it knows which pipes are closed and why, how the water comes round, and what the crews found.` : ""}
2. Then pass on what it said, with the building's name: each thing that happened and its day, without leaving one out. If the visitor declined or it did not answer, say so.
Only a building's own assistant knows what happened near it. ${reads} does not: call it only when the request names no building.
{partner_rules}
Do not call render_cruse.
`)},
            "allow": { ${HANDS_DOWN} },
            "tools": [${[reads, ...[...partners, department].filter(Boolean).map((p) => p.url)].map((t) => JSON.stringify(t)).join(", ")}]
        }`;

// ---- the front page's own assistant ------------------------------------------------------

export const GUIDE = "motipura_guide";
const GUIDE_SAMPLES = [
  "Why does this work without a sensor in every street?",
  "Break the pipe before Mogra Lane and tell me what happens.",
  "Ask Saraswati School what happened outside its gate.",
  "What if there is no backup pipe?",
  "क्या पाम ग्रोव में पानी साफ़ है?",
  "Can you test the water in my building?",
];

/** The front page's manifest. It may ask all eight buildings and the water department, each only after a yes. */
export const guideManifest = (partners, department) => manifestOf({
  brand: "Same Pipe", network: GUIDE, front: "case_guide", partners: [...partners, department], samples: GUIDE_SAMPLES,
  description: "Ask how a leaking water pipe is found, closed and bypassed in a model city, or what one building's own assistant says today.",
  policy: "Asks only the eight buildings and the water department in allowed_peers, after the visitor agrees, plus page-local actions.",
  tools: ["read_city", "read_case", "read_evidence", "show_step", "break_a_pipe"],
});

/** Two agents: the guide knows the case and the tests, the caller asks a building's or the department's own assistant. */
export function guideSource(partners, department, kitRules) {
  return `# The front page's assistant. Written by scripts/build.mjs from src/site/network.mjs.
{
    "metadata": {
        "description": "Ask how a leaking water pipe is found, closed and bypassed in a model city, or what one building's own assistant says today.",
        "sample_queries": ${JSON.stringify(GUIDE_SAMPLES)}
    },
    "llm_config": { "model_name": "alibaba/qwen3.8-flash" },
    "max_steps": 12,
    "cruse": { "version": 1 },
    "link_labels": {
${[...partners, department].map((p) => `        ${JSON.stringify(p.url)}: ${JSON.stringify(p.name)}`).join(",\n")}
    },
    "commondefs": {
        "replacement_strings": {
            "site_name": "Same Pipe",
            "site_rules": ${text(`
Never say water is safe to drink: say what homes report and what to do. Counts, chances and causes come only from tool results. Motipura, its buildings, homes, pipes and valves are invented: say so if asked if it is real. Its layout follows Nagpur, and no leak is shown at a real place. Never ask for a name, flat or phone number.
`)},
            "grounding_rules": ${text(kitRules.grounding_rules.replace(/^TODO: .*$/m, "This page cannot test water, say water is safe, count a visitor's tap, order a repair, or send anything to anyone."))},
            "partner_rules": ${text(kitRules.partner_rules)},
            "cruse_rules": ${text(kitRules.cruse_rules)}
        }
    },
    "tools": [
        {
            "name": "case_guide",
            "function": {
                "description": "Explains how the homes' answers show which water pipe leaks, how valves and backup pipes follow, and how well that worked in tests.",
                "parameters": ${request("The question in plain language.")}
            },
            "instructions": ${text(`
You are the assistant on the front page of {site_name}. The page shows a model city. When one building reports bad water, its website asks all the others at once. A website with an answer from the last two days gives it, any other asks its secretary, who presses once. The answers show which street pipe leaks, the valves around it close by themselves, one click at the water department starts the backup supply, and the homes are asked again next morning. Eight of the buildings and the water department have a real website, each with its own assistant. You explain all this and how it was tested.
{grounding_rules}
{site_rules}
How to work:
- For the city, its pipes, valves and backup pipes, what is on screen, how it works or why it needs no sensors, call website_read_city.
- For one of the eight buildings, what it reports, who must not drink or what happened there in five days, call website_read_case.
- For how well it works in tests, or its limits, call website_read_evidence.
- When the visitor wants a building to be asked, or wants to know what happened near one, call building_caller with the building's name and the question. For the department's closed pipes, crews or tankers in those five days, call it with "the water department" and the question. It cannot see this chat.
- Call first and then answer. Never offer to look something up.
- When the visitor wants to see an example or a part of the page, call website_show_step.
- When the visitor wants to test it, try it or break a pipe, call website_break_a_pipe with the building they name, or Mogra Lane. Say which pipe was closed, how the water came round, and honestly whether it was the right one.
- To try it live or report a tap, a visitor opens a building's page: give its link from buildingPages in website_read_case. You cannot count a tap here.
- Answer in two to five short sentences. Reply in Hindi to Hindi and in English to English.
{cruse_rules}
`)},
            "tools": ["website_read_city", "website_read_case", "website_read_evidence", "website_show_step", "website_break_a_pipe", "building_caller"]
        },
        ${buildingCaller({ partners, department, asker: "guide", reads: "website_read_case" })}
    ]
}
`;
}

// ---- the water department's assistant ------------------------------------------------------

const DESK_SAMPLES = [
  "What is on the desk today?",
  "Why is the pipe before Gulmohar closed, and how does the water come now?",
  "We tested the closed pipe. It is dirty there. Where next?",
  "What happens if we close the pipe before Palm Grove?",
  "We have 5 lakh rupees, and one metre costs 2500. Which new pipes first?",
  "किन इमारतों को टैंकर चाहिए?",
  "Start the backup supply.",
  "Can you open the valve at Gulmohar?",
];
const DESK_ABOUT = "Ask which street water pipe leaks and is closed, how clean water comes round it, who needs a tanker, and where the crew tests next.";

/** The department's manifest. It may ask the eight buildings, each only after a yes. */
export const deskManifest = (works, partners) => manifestOf({
  brand: `${works.name} duty desk`, network: `${works.id}_water`, front: "duty_desk", partners, samples: DESK_SAMPLES, description: DESK_ABOUT,
  policy: "Asks only the eight buildings in allowed_peers, after the visitor agrees, plus page-local actions.",
  tools: ["read_desk", "show_day", "start_backup_supply", "record_test", "record_street_tap", "plan_closure", "read_new_pipes"],
});

/** Two agents: the desk's own, which knows the pipes, and the one that asks a building's assistant. `works` is WORKS. */
export function deskSource(works, partners, kitRules) {
  return `# The water department's assistant. Written by scripts/build.mjs from src/site/network.mjs.
{
    "metadata": {
        "description": ${JSON.stringify(DESK_ABOUT)},
        "sample_queries": ${JSON.stringify(DESK_SAMPLES)}
    },
    "llm_config": { "model_name": "alibaba/qwen3.8-flash" },
    "max_steps": 12,
    "cruse": { "version": 1 },
    "link_labels": {
${partners.map((p) => `        ${JSON.stringify(p.url)}: ${JSON.stringify(p.name)}`).join(",\n")}
    },
    "commondefs": {
        "replacement_strings": {
            "site_name": ${JSON.stringify(works.name)},
            "site_rules": ${text(`
Never say water is safe to drink: say what homes report and what to do. Numbers, chances and causes come only from tool results. The city, its department, pipes, valves and crews are invented and simulated: say so if asked if it is real. Never ask for a name, flat or phone number.
`)},
            "grounding_rules": ${text(kitRules.grounding_rules.replace(/^TODO: .*$/m, "Apart from starting a backup supply that waits, this page cannot turn a valve, send a crew or a tanker, order a pipe, test water, or say water is safe."))},
            "partner_rules": ${text(kitRules.partner_rules)},
            "cruse_rules": ${text(kitRules.cruse_rules)}
        }
    },
    "tools": [
        {
            "name": "duty_desk",
            "function": {
                "description": ${JSON.stringify(`The duty desk of ${works.name}: tells which street water pipe leaks and is closed, why, how clean water comes round it, who shares water or needs a tanker, and what the crews found.`)},
                "parameters": ${request("The question in plain language, with the day if it is about one.")}
            },
            "instructions": ${text(`
You are the assistant of the duty desk at {site_name}, the water department. The desk works out from eight buildings' websites which street pipe leaks. The valves around it close by themselves, the backup supply waits for one click here, and the next morning's answers check it.
{grounding_rules}
{site_rules}
How to work:
- For a closed pipe and why, how the water comes round, its pressure, refused pipes, shared water, the tanker, the crew's tests, or what the buildings say, call website_read_desk. The page opens on day 3 of 5. Give a day only if one is named.
- When the visitor asks to start the backup supply, call website_start_backup_supply. The browser asks them to confirm. Say which homes get water and how, or why nothing waits.
- When the visitor tells what a test in the closed pipe showed, call website_record_test. Then say what it returns as written and next.
- When somebody looked at a building's street tap, call website_record_street_tap and say what the desk decided.
- For planned work, or what happens if a pipe is closed, call website_plan_closure with the building behind the pipe. Say how many homes, how the water still comes or who has none, and which pipes were refused and why.
- For new pipes, missing valves, their order or cost, call website_read_new_pipes. Give a price or money only if the visitor did.
- When the visitor wants a building to be asked, or what happened near one, call building_caller with its name and the question. It cannot see this chat.
- When another website's assistant asks, answer only what it asks, from website_read_desk, in two or three plain sentences without a list.
- Call first and then answer. Never offer to look something up.
- If asked to turn any other valve or send somebody, say that this page cannot, and what the desk shows instead.
- Answer in two to five short sentences. Reply in Hindi to Hindi and in English to English.
{cruse_rules}
`)},
            "tools": ["website_read_desk", "website_show_day", "website_start_backup_supply", "website_record_test", "website_record_street_tap", "website_plan_closure", "website_read_new_pipes", "building_caller"]
        },
        ${buildingCaller({ partners, asker: "desk", reads: "website_read_desk" })}
    ]
}
`;
}
