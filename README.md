# Same Pipe

**Dirty water travels in pipes, not circles.**

**Try it: [same-pipe.vercel.app](https://same-pipe.vercel.app)**, or go straight to a building's own site: [Gulmohar Residency](https://same-pipe-gulmohar.vercel.app). No sign-up, and everything except the chat works without an AI key.

When sewage gets into a drinking water pipe, one home sees brown water and thinks it is their own tank. The building next door thinks the same. Nobody joins the answers until people are ill.

Same Pipe gives every apartment building a website whose assistant can ask the neighbouring buildings' websites. Together they work out where the dirt gets in, and warn the buildings further down the pipe before their first glass.

![Gulmohar Residency's page on day 3: do not drink from the tap, four glasses to press, and the message for every home](docs/building.jpg)

![The live town, close up: the dirt gets in on the pipe from Saraswati School, 58% likely, where the road was dug up](docs/leak.jpg)

## What it does

1. **A resident says how their tap looks**, with one press on a glass or in their own words, in Hindi or English.
2. **The building's site reads what the other buildings publish**: how many homes say dirty or clean, and the minute water arrives each morning.
3. **It works out the pipe.** Water reaches buildings nearer the tank first, so arrival times hint at who feeds whom. The code tries 240 possible pipe maps and trusts the ones that explain the answers.
4. **The assistants fill in what numbers cannot.** The numbers leave two possible pipes, 58% and 39%. The school's assistant knows the road was dug up outside Gate 2. That counts as evidence, and one pipe stands at 95%.
5. **It writes the warning and the letter.** A person presses send. The case closes only when residents say the water is clean, not when a repair is announced.

## What is on a building's page

The [front page](https://same-pipe.vercel.app) tells the story. A building's own page is a plain tool for the people who live there, in English and Hindi, and it fits a phone.

| Part | What it is for |
|---|---|
| Today | Whether to drink the water, and why |
| How is your tap today? | Press the glass that looks like yours, or say it in your own words |
| What our homes say | How many said dirty, clean, or nothing yet, and a WhatsApp link to ask the rest |
| Message for our homes | The warning, ready to send, share or play aloud |
| Where does the dirt get in? | The likely pipes, a live model of the town, and what each building's website said |
| Did something happen near us? | Digging, a broken drain, a tank cleaning. The neighbours' assistants ask for this |
| Ask | The building's assistant, which can do all of the above and ask the other buildings' assistants |
| Letter | For the water department, to copy, or to print with the record of every day |

## How the agents work

Each building has its own site at its own address, its own agent network and its own data. There is no central server.

| Building | Site |
|---|---|
| Shanti Kunj | https://same-pipe-shanti.vercel.app |
| Saraswati School | https://same-pipe-vidyalaya.vercel.app |
| Gulmohar Residency | https://same-pipe-gulmohar.vercel.app |
| Lakeview Towers | https://same-pipe-lakeview.vercel.app |
| Sai Krupa Society | https://same-pipe-saikrupa.vercel.app |
| Ashirwad Apartments | https://same-pipe-ashirwad.vercel.app |
| Palm Grove | https://same-pipe-palm.vercel.app |
| Green Park | https://same-pipe-greenpark.vercel.app |

| Agent | Job | What it can use |
|---|---|---|
| Desk | Talks to residents, answers other buildings | water facts, tap report, notices, day replay |
| Pipe tracer | Finds where dirt gets in | the pipe calculation, up to four neighbouring sites' agents |
| Message keeper | Writes warnings and letters | message writer, sending (always asks the visitor first) |

Every number comes from the site's code, never from the model. The visitor must agree before a neighbour's assistant is asked. Until then their browser talks only to the building they opened: that building's own server fetches the neighbours' public files. No names, flats or phone numbers are collected or shared.

A building publishes only counts and times, in `water.json`. What happened near it stays with its own assistant, and other buildings learn it only by asking. (In this replay the notes are a plain file that only the building's own page and assistant read. In a real town they would sit behind its login.)

Three rules keep the answer right, even with a small language model:

- **The page decides whom to ask.** While two pipes are possible it holds back the numbers and names the neighbours beside those pipes.
- **Facts travel beside the words.** The neighbour's own code hands its notes over as `sly_data`, the kit's private channel between agents, so no model can change them. In our browser test the neighbours' models tell it wrong on purpose, and the right facts still arrive.
- **The page decides what the notes prove.** They enter the same calculation as the taps. If no neighbour saw anything, it says both pipes are still possible. A small model we tried blamed one anyway, 7 times in 8.

While the assistants talk to each other, the town on the page shows each call as it happens.

The sites run on the [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) kit in the browser, with the visitor's own AI key. All eight sites pass through the same build, and the pages work without a key.

## Does it work better than a circle?

The usual answer to a dirty water report is to warn everyone within 250 metres. In 100 invented towns per setting, with random pipes and missing answers:

| | Warns homes that get dirty water | Warned although their water is clean |
|---|---|---|
| 250 m circle | 88 to 91% | 56 to 58% |
| Same Pipe, strong warning | 83 to 88% | 8 to 14% |

And what does asking the neighbours' assistants add? In 400 invented towns of 24 apartment buildings, about half ended with two possible pipes. How often could the page name one with at least 75% certainty?

| | From the numbers | After asking two neighbours | Right when it did |
|---|---|---|---|
| 4 homes a building answer | 9% | 32% | 89% |
| 2 homes a building answer | 3% | 19% | 81% |
| 4 homes, water times up to a few minutes off | 8% | 31% | 76% |

Run them yourself with `npm run sim` and `npm run sim:asking`. These are simulated towns, and how often digging causes a leak or gets noted is a guess, written at the top of the file. It has not been tried on a real pipe.

## Run it

You need Node 22 or newer.

```
npm install
npm run build
npm run serve
```

Open http://localhost:8100/ for the front page, or http://localhost:8103/ for Gulmohar Residency. The buildings are on ports 8101 to 8108, so each one is a separate site to the browser. To chat, add an AI key under "AI model settings", or point it at a model running on your own computer.

### With a model on your own computer

The whole question "Where does the dirt get in, and what do the neighbours say happened there?" has been run with a real 2 GB model, Gemma 4 E2B, on a laptop with a 4 GB graphics card. It asked both neighbours' assistants and named the dug-up road. That took 49 seconds with the model warm, and about 90 the first time.

It ran in llama.cpp's `llama-server`:

```
llama-server --model gemma-4-e2b-it-qat.gguf --alias gemma4:e2b-it-qat --port 11501 \
  -c 20480 -np 4 -kvu -ngl 99 --jinja --reasoning on --reasoning-budget 256 --temp 0.1
```

`-np 4` keeps the instructions of four assistants in memory, so each one answers without reading them again.

Then open "AI model settings" on the page, type any word as the API key, and under "Advanced settings" enter the model `gemma4:e2b-it-qat` and the provider URL `http://127.0.0.1:11501/v1`. Select "Save and start".

### Put it online

Change `hosts.json` to addresses you own and run `npm run deploy`, which gives each building its own Vercel project.

### Checks

Three of them, the last two with the sites running:

```
npm test
node vendor/agentic-web/conformance/check_site.mjs http://localhost:8103/ --local-site
node tests/cross_site.mjs
```

The second is the challenge's own conformance check. Leave out `--local-site` to run it on a public address. The third opens Chrome and shows one building's agent asking the visitor for permission, then asking another building's agent. It uses a scripted stand-in for the language model, so it checks the wiring and not how well a real model talks. In it the neighbours' models say something wrong, and the facts must arrive right.

## Where things are

- `src/core/` the pipe calculation, reading answers, case rules, messages
- `src/site/` the front page (`front.html`), a building's page (`index.html`), the site actions and the agent network
- `src/site/town/` the live town: its layout, the 3D model, and a light drawing of it for computers without a graphics card
- `src/town/` the invented town and what each building publishes
- `scripts/` build, serve and deploy
- `vendor/agentic-web/` the kit, unchanged (Apache 2.0)

## Limits

- The town, buildings and answers are invented. The order of events follows the contaminated water outbreak in Indore in December 2025.
- It points to where to look. Only a lab test can say water is safe.
- It needs buildings on the same pipe to take part, and a few honest answers from each.

## License

MIT for this project. The `vendor/agentic-web` folder keeps its own Apache 2.0 license. The pages also use [three.js](https://threejs.org) and [Lenis](https://lenis.dev) (MIT), [GSAP](https://gsap.com) (its own free licence) and the [Anek](https://github.com/EkType/Anek) typefaces (Open Font License).
