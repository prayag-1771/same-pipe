# Same Pipe

**Dirty water travels in pipes, not circles.**

When sewage gets into a drinking water pipe, one home sees brown water and thinks it is their own tank. The building next door thinks the same. Nobody joins the answers until people are ill.

Same Pipe gives every apartment building a website whose assistant can ask the neighbouring buildings' websites. Together they work out where the dirt gets in, and warn the buildings further down the pipe before their first glass.

**Try it: https://prayag-1771.github.io/same-pipe/** Start at Gulmohar Residency and press the days. The map, the tap report and the warnings need no key. The chat uses your own AI key, which stays in your browser tab.

![The pipe map on day 3: dirt gets in between Saraswati School and Gulmohar Residency](docs/map.png)

## What it does

1. **A resident says how their tap looks**, by picking a glass or in their own words, in Hindi or English.
2. **The building's site reads what the other buildings publish**: how many homes say dirty or clean, and the minute water arrives each morning.
3. **It works out the pipe.** Water reaches buildings nearer the tank first, so arrival times hint at who feeds whom. The code tries 240 possible pipe maps and trusts the ones that explain the answers.
4. **The assistants fill in what numbers cannot.** The numbers leave two possible pipes. The school's assistant knows the road was dug up outside Gate 2. That settles it.
5. **It writes the warning and the letter.** A person presses send. The case closes only when residents say the water is clean, not when a repair is announced.

## How the agents work

Each building has its own site, its own agent network and its own data. There is no central server.

| Agent | Job | What it can use |
|---|---|---|
| Desk | Talks to residents, answers other buildings | water facts, tap report, day replay |
| Pipe tracer | Finds where dirt gets in | the pipe calculation, up to four neighbouring sites' agents |
| Message keeper | Writes warnings and letters | message writer, sending (always asks the visitor first) |

Every number comes from the site's code, never from the model. When the buildings are on separate addresses, the visitor must agree before a neighbour's assistant is asked. On the public demo all eight share one address, so the browser treats them as one site and the kit does not ask. No names, flats or phone numbers are collected or shared.

The sites run on the [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) kit in the browser, with the visitor's own AI key. All eight sites pass through the same build, and the pages work without a key.

## Does it work better than a circle?

The usual answer to a dirty water report is to warn everyone within 250 metres. In 100 invented towns per setting, with random pipes and missing answers:

| | Warns homes that get dirty water | Warned although their water is clean |
|---|---|---|
| 250 m circle | 88 to 91% | 56 to 58% |
| Same Pipe, strong warning | 83 to 88% | 8 to 14% |

Run it yourself with `npm run sim`. These are simulated towns. It has not been tried on a real pipe.

## Run it

You need Node 22 or newer. There is nothing to install.

```
npm run build
npm run serve
```

Open http://localhost:8103/ for Gulmohar Residency. The other buildings are on ports 8101 to 8108, so each one is a separate site to the browser. To chat, add an AI key under "AI model settings", or point it at a model running on your own computer.

Three checks, the last two with the sites running:

```
npm test
node vendor/agentic-web/conformance/check_site.mjs http://localhost:8103/ --local-site
node tests/cross_site.mjs
```

The second is the challenge's own conformance check. It passes on the public site too. The third opens Chrome and shows one building's agent asking the visitor for permission, then asking another building's agent. It uses a scripted stand-in for the language model, so it checks the wiring and not how well a real model talks.

## Put it online

`npm run build -- --base https://your.address/` puts all eight buildings under one address with a front page. That is what the workflow in `.github/workflows/pages.yml` publishes to GitHub Pages on every push. `--hosts hosts.json` gives each building its own address instead.

## Where things are

- `src/core/` the pipe calculation, reading answers, case rules, messages
- `src/site/` the page, the site actions and the agent network
- `src/town/` the invented town and what each building publishes
- `scripts/` build and serve
- `vendor/agentic-web/` the kit, unchanged (Apache 2.0)

## Limits

- The town, buildings and answers are invented. The order of events follows the contaminated water outbreak in Indore in December 2025.
- It points to where to look. Only a lab test can say water is safe.
- It needs buildings on the same pipe to take part, and a few honest answers from each.

## License

MIT for this project. The `vendor/agentic-web` folder keeps its own Apache 2.0 license.
