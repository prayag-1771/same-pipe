# Same Pipe

**Dirty water travels in pipes, not circles.**

**Try it: [same-pipe.vercel.app](https://same-pipe.vercel.app)**, or go straight to a building's own site: [Gulmohar Residency](https://same-pipe-gulmohar.vercel.app). No sign-up, and everything except the chat works without an AI key.

When sewage enters a drinking-water main, one home sees brown water and thinks it is their own tank. The building next door thinks the same. Nobody joins the answers until people are ill.

Same Pipe gives every apartment building a website whose agent can ask the neighbouring buildings' agents. Together they work out where on the pipe the contamination enters, warn the buildings downstream, and tell each one by when to close its tank valve, so the dirty water never gets in.

![The town on day 3: clean water in blue, dirty water in amber, and the buildings told not to drink marked in red](docs/town.jpg)

![The next morning: the four warned buildings have closed their tank valves, the brown water stops at the red wheels, and each building counts down to it](docs/valves.jpg)

![Gulmohar Residency's page after one home reported brown water: do not drink from the tap, close our tank valve before 06:08, and the live town with the two likely pipes](docs/building.jpg)

![The entry point, close up: the evidence for one pipe goes from 58% to 95% after asking two neighbours' agents](docs/leak.jpg)

## What it does

1. **A resident says how their tap looks**, with one press on a glass that looks like it or in their own words, in Hindi or English.
2. **The building's site reads what the other buildings publish**: how many homes say dirty or clean, and the minute water arrives each morning.
3. **It works out the pipe.** Water reaches buildings nearer the tank first, so arrival times hint at who feeds whom. The code tries 240 possible pipe maps and trusts the ones that explain the answers.
4. **The assistants fill in what numbers cannot.** The numbers leave two possible pipes, 58% and 38%. The school's assistant knows the road was dug up outside Gate 2 and the drain was hit. That counts as evidence, and one pipe stands at 95%.
5. **It keeps the dirty water out of the tanks.** Water reaches one building after the other: Gulmohar Residency at 06:08, Ashirwad Apartments at 06:21. So each building on the dirty stretch is told the evening before to close its tank valve before that minute.
6. **It writes the warning and the letter.** A person presses send. The case closes only when residents say the water is clean, not when a repair is announced.

One report is enough to start all this. When somebody presses the brown glass, the page counts it, asks the other sites, finds the place, works out the minute and writes the messages by itself, and shows each step. It stops where a person has to decide.

**And if the water still looks clear?** Sewage uses up the chlorine in pipe water before anyone sees it. A resident can lay a chlorine strip beside its own colour chart and take one photo of both. The page reads the strip against the chart in the same picture, so the light and the brand matter little, and the result counts as evidence like a tap. On day 2 of the replay, a strip without chlorine at Lakeview Towers turns "boil it" into "do not drink", a day earlier.

### "The water has come"

Where water runs for an hour a day, everyone waits for it. So a building's page has a button for whoever sees it first: "Water has come".

- **The next buildings know it is on its way.** Ashirwad Apartments reads "Water is on its way, here at about 06:21. It came to Saraswati School at 06:04." If the whole supply is late, every time moves with it.
- **If the water is dirty, the caretaker's message says to close the valve now**, minutes before it arrives.
- **The pipe map gets better every day.** The map is worked out from arrival times, and people remember those badly. The presses put them right, even when the supply is late on some days or somebody presses at a wrong time.

This gives people a reason to open the page on ordinary days, so it is already in use on the day the water turns brown.

### Any building can join

The [form](https://same-pipe.vercel.app/add/) asks the building's name, how many homes it has, which building it stands next to and when its water comes. Then there are two ways.

- **Try it in Motipura.** The new building's page opens at once in the invented town. It asks the eight buildings' websites, stands on the live model as the ninth building, and says by when to close the valve. Everything the page needs is in its link, so there is no account and nothing is stored. A neighbour's page asks its residents before it adds a newcomer.
- **Get a real website.** The form hands over a .zip with the whole website and a small server for it. It needs Node 22 and nothing else. The server counts what the homes say, keeps the counts for 14 days, and publishes them for the neighbours. Only people who opened the building's own link can answer, and it asks for no name, flat or phone number.

A building does not have to wait for its neighbours. Alone, its page counts its homes, says when the water came and writes the warning and the letter. It does not guess what it cannot know: it says that the dirt can come from the street pipe or from the building's own tank, and asks somebody to look at the street tap. Each neighbour that joins makes the place clearer, and every page has a ready message to invite one.

An invented building and a real one are never worked out together.

![The form: a new building, Rose Villa, next to Ashirwad Apartments, and the pipe it probably gets its water from](docs/add.jpg)

## What is on a building's page

The [front page](https://same-pipe.vercel.app) is a map: find a building, see what its website says on each day, play the case, or break a pipe yourself. Below it are the method and the evidence. Its own assistant answers questions about them, and can ask any of the eight buildings' assistants for you. A building's own page is a plain tool for the people who live there, in English and Hindi, and it fits a phone.

| Part | What it is for |
|---|---|
| Today | Whether to drink the water, and why, and by when to close the tank valve. Whether today's water has come or is on its way. The message for the caretaker is written |
| How is your tap today? | Press the glass that looks like your water, say it in your own words, or check a chlorine strip by photo. Then see what the page does by itself |
| What our homes say | How many said dirty, clean, or nothing yet, and a WhatsApp link to ask the rest |
| Message for our homes | The warning, ready to send, share or play aloud |
| Where does the contamination enter? | The likely pipes, a live model of the town, and what each building's website said |
| Did something happen near us? | Digging, a broken drain, a tank cleaning. The neighbours' assistants ask for this |
| Ask | The building's assistant, which can do all of the above and ask the other buildings' assistants. Gulmohar Residency's page can also play a recorded run, for visitors without an AI key |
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
| Desk | Talks to residents, answers other buildings | water facts, tap report, "the water has come", notices, day replay |
| Pipe tracer | Finds where the contamination enters | the pipe calculation, up to four neighbouring sites' agents |
| Message keeper | Writes warnings, the caretaker's message and letters | message writer, sending (always asks the visitor first) |

The front page has two agents of its own: a guide that knows the case and the tests, and a caller that asks one building's assistant when the visitor wants to hear it from the building itself.

Every number comes from the site's code, never from the model. The visitor must agree before a neighbour's assistant is asked. Until then their browser talks only to the building they opened: that building's own server fetches the neighbours' public files. No names, flats or phone numbers are collected or shared.

A building publishes only counts and times, in `water.json`. What happened near it stays with its own assistant, and other buildings learn it only by asking. (In this replay the notes are a plain file that only the building's own page and assistant read. In a real town they would sit behind its login.)

Three rules keep the answer right, even with a small language model:

- **The page decides whom to ask.** While two pipes are possible it holds back the numbers and names the neighbours beside those pipes.
- **Facts travel beside the words.** The neighbour's own code hands its notes over as `sly_data`, the kit's private channel between agents, so no model can change them. In our browser test the neighbours' models tell it wrong on purpose, and the right facts still arrive.
- **The page decides what the notes prove.** They enter the same calculation as the taps. If no neighbour saw anything, it says both pipes are still possible. A small model we tried blamed one anyway, 7 times in 8.

While the assistants talk to each other, the town on the page shows each call as it happens.

### A real run, recorded

![Who worked when in a 53 second run: the desk, the pipe tracer, the school's desk and Palm Grove's desk](docs/run.jpg)

A resident asked "Where does the contamination enter, and what do the neighbours say happened there?" Four agents on three websites answered it with a real 2 GB model, Gemma 4 E2B, on a laptop with a 4 GB graphics card. It took 53 seconds, 11 model calls, two permissions and two private hand-overs. [Watch it on the map](https://same-pipe-gulmohar.vercel.app/?run#assistant), or read [the whole record](src/site/run.json). `scripts/record.mjs` copies it from the kit's own event log and changes nothing. In this run a test script gave the permissions at once; a resident reads the question first.

### Other questions, with the same small model

Tried on 27 December 2026 with the instructions as they are now. Each was asked once or twice, so this shows that a 2 GB model can do it, not how often it will.

| Question | What the assistants did |
|---|---|
| My tap water is yellow and smells. Is it only my home? (English and Hindi) | Counted the tap, then said how many homes report the same, not to drink it, where the contamination enters, by when to close the tank valve, and that the warning waits for a yes |
| Where does the contamination enter, and what do the neighbours say? | Asked both neighbours after permission, and gave the place, the chance and what each one said |
| Write the letter to the water department. | Gave the page's letter word for word |
| Ask Saraswati School what happened outside its gate. | Asked the school's own assistant after permission |
| Is the water clean in Palm Grove? (Hindi) | Asked Palm Grove's assistant and gave its counts |
| How is this better than warning everyone nearby? | Gave the share of needless warnings for both |
| Break the pipe before Lakeview Towers. | Broke it, and said that the websites named the wrong place this time |

Several of these went wrong at first. The model asked whether yellow water is dirty, and read its own instructions out to the resident. So the page now hands it finished facts, and no instruction that it could repeat.

## How the entry point is calculated

![Three plans of the same town: pipes that could exist, the two that explain the homes' answers, and the one left after asking two neighbours](docs/method.jpg)

1. **Supply times.** Water reaches nearer buildings first, so each pair of buildings gets a chance of being joined by a pipe.
2. **Homes' answers.** 240 complete pipe maps are drawn from those chances. Each one is weighed by how well it explains who reports dirty water.
3. **What the neighbours' agents say.** A broken drain beside a pipe counts 8 times, a dug-up road 3 times, and "nothing happened" 0.6 times.

The assumptions stand at the top of [src/core/pipe.js](src/core/pipe.js), and the front page prints them from there. The language model never calculates.

The sites run on the [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) kit in the browser, with the visitor's own AI key. One script builds the front page and all eight buildings' sites, and the pages work without a key.

## Break a pipe yourself

On the front page, press "Break a pipe yourself" and click any building. The pipe just before it breaks, random homes answer, some of them wrongly, and the same calculation has to find the place. It is never told what broke. Then close the warned buildings' valves and watch which tanks stay clean the next morning. "Do it 100 times" repeats the test with other homes, next to a plain 250 metre circle. The page's assistant can run it too.

![A visitor broke the pipe just before Lakeview Towers. The websites named the same place, 99% sure, and warned all three buildings with dirty water](docs/test.jpg)

Each of the eight pipes broken 1,000 times:

| Homes that answer in a building | Found the place | Buildings with dirty water told not to drink | Clean buildings told so wrongly |
|---|---|---|---|
| about 2 | 75% | 83% | 2% |
| **about 4** | **93%** | **97%** | **1%** |
| about 6 | 97% | 99% | 2% |
| 250 m circle, about 4 | does not say | 84% | 46% |

The homes answer at the rates the method assumes, in this one small town, so this shows the logic at its best. The harder tests are below.

## Does it work better than a circle?

A simple answer to a dirty water report is to warn everyone within a set radius, here 250 metres. In 100 invented towns per setting, with random pipes and missing answers:

| | Warns homes that get dirty water | Warned although their water is clean |
|---|---|---|
| 250 m circle | 88–91% | 56–58% |
| Same Pipe, strong warning | 83–88% | 8–14% |

And what does asking the neighbours' assistants add? In 400 invented towns of 24 apartment buildings, about half ended with two possible pipes. How often could the page name one with at least 75% certainty?

| | From the numbers | After asking two neighbours | Right when it did |
|---|---|---|---|
| 4 homes a building answer | 9% | 32% | 89% |
| 2 homes a building answer | 3% | 19% | 81% |
| 4 homes, water times up to a few minutes off | 8% | 31% | 76% |

And the daily presses? In 1,000 invented towns of 12 buildings, each building first gave its water time from memory. How often was the right place found?

| Times from memory are off by about | Before any press | After 3 days | After a week |
|---|---|---|---|
| 5 minutes | 78% | 86% | 91% |
| 10 minutes | 71% | | 90% |

There, 6 buildings in 10 press on a day, up to 4 minutes late, 1 press in 20 is far off, and on 3 days in 10 the whole supply is late.

The strip reading was tried on 4,000 drawn photos with yellow light, shade and camera noise. Water with almost no chlorine was read right in 94%, the page asked for another photo in 6%, and it was wrong in 0.3%. Water with enough chlorine was read right in 99.9%. No real strips have been tried yet.

Run them yourself with `npm run sim`, `npm run sim:asking`, `npm run sim:presses` and `npm run sim:strip`. These are simulated towns, and how often digging causes a leak or gets noted is a guess, written at the top of the file. It has not been tried on a real pipe.

## Run it

You need Node 22 or newer.

```
npm install
npm run build
npm run serve
```

Open http://localhost:8100/ for the front page, or http://localhost:8103/ for Gulmohar Residency. The buildings are on ports 8101 to 8108, so each one is a separate site to the browser. To chat, add an AI key under "AI model settings", or point it at a model running on your own computer.

### With a model on your own computer

The recorded run above took 53 seconds with the model warm. The first question after starting it takes about 100 seconds, which is longer than the kit's 90 second limit for one message, so ask something small first.

It ran in llama.cpp's `llama-server`:

```
llama-server --model gemma-4-e2b-it-qat.gguf --alias gemma4:e2b-it-qat --port 11501 \
  -c 20480 -np 4 -kvu -ngl 99 --jinja --reasoning on --reasoning-budget 256 --temp 0.1
```

`-np 4` keeps the instructions of four assistants in memory, so each one answers without reading them again.

Then open "AI model settings" on the page, type any word as the API key, and under "Advanced settings" enter the model `gemma4:e2b-it-qat` and the provider URL `http://127.0.0.1:11501/v1`. Select "Save and start".

### Try two real buildings on one computer

Download two websites from the form, unpack them, and start each on its own port. `LOCAL=1` lets them read each other on this computer. Without it a site only reads neighbours at public `https` addresses, or the ones its own building wrote down in the form.

```
PORT=8301 LOCAL=1 node server.mjs
PORT=8302 LOCAL=1 node server.mjs
```

Then add each one's address on the other's page, under "Is a building missing?". The README in the .zip says how to put one online.

### Put it online

Change `hosts.json` to addresses you own and run `npm run deploy`, which gives each building its own Vercel project.

### Checks

Three of them, the last two with the sites running:

```
npm test
node vendor/agentic-web/conformance/check_site.mjs http://localhost:8103/ --local-site
node tests/cross_site.mjs
```

The second is the challenge's own conformance check. The front page (port 8100), every building, and a downloaded website pass it. Leave out `--local-site` to run it on a public address. The third opens Chrome and shows one building's agent asking the visitor for permission, then asking another building's agent, and then the front page's agent doing the same. It uses a scripted stand-in for the language model, so it checks the wiring and not how well a real model talks. In it the neighbours' models say something wrong, and the facts must arrive right.

## Where things are

- `src/core/` the pipe calculation, the times water comes, the tank valves, the chlorine strip, reading answers, case rules, messages, a new building's data, the blind test
- `src/site/` the front page (`front.html`, `front.js`), a building's page (`index.html`, `app.js`), what their assistants may do (`front-actions.js`, `site-actions.js`), the agent networks (`network.mjs`) and the recorded run (`run.json`)
- `src/site/add.html`, `add.js` the form that adds a building
- `src/live/` the small server of a real building's website
- `src/site/town/` the live town: its layout, the 3D model, and a light drawing of it for computers without a graphics card
- `src/town/` the invented town and what each building publishes
- `scripts/` build, serve, deploy, and turning a chat into a recorded run
- `vendor/agentic-web/` the kit, unchanged (Apache 2.0)

## Limits

- The town, buildings and answers are invented. The order of events follows the contaminated water outbreak in Indore in December 2025.
- It points to where to look. Only a lab test can say water is safe.
- On the very first morning somebody has to report at once for the next buildings to close in time. From the second day the pipe is known, and the message goes out the evening before.
- "The water has come" is as good as the people who press it. When nobody does, the page shows the usual time and says so.
- A closed valve means no fresh water, so the letter asks the department for a tanker, and only buildings that are told not to drink are asked to close.
- A strip shows chlorine, not germs, and the reading has only been tried on drawn photos.
- To find the place on the pipe it needs neighbouring buildings to take part, and a few honest answers from each.
- A real building's website has been tried on one computer, with two buildings and made-up answers, and not yet in a real building. It needs a computer or a host that keeps its files. A free host that forgets files when it sleeps would forget the answers.
- Whoever has a building's link can answer for it. The page counts one answer for each browser and never more answers than homes, and a new link needs a new key in `building.json`.
- On a real building's website, anyone who opens it can read the notes about what happened nearby. Phone numbers are taken out of them.

## License

MIT for this project. The `vendor/agentic-web` folder keeps its own Apache 2.0 license. The pages also use [three.js](https://threejs.org) (MIT), [GSAP](https://gsap.com) (its own free licence) and the [Inter](https://github.com/rsms/inter) and [IBM Plex](https://github.com/IBM/plex) typefaces (Open Font License).
