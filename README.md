# Same Pipe

**When sewage leaks into a street water pipe: find the pipe, close it, send clean water round it, and ask the homes whether it worked.**

**Try it: [same-pipe.vercel.app](https://same-pipe.vercel.app).** Press "Play: heavy rain, two leaks", or press any pipe to break it. Then see both sides at work: [the water department's duty desk](https://same-pipe-waterworks.vercel.app) and [one building's own site](https://same-pipe-gulmohar.vercel.app). No sign-up, and everything except the chat works without an AI key.

![The model city after a leak: the pipe is closed, white arrows show the way clean water comes round, and four backup pipes were refused as too weak](docs/city.jpg)

## The problem

Many street water pipes have no sensors. So when sewage leaks into one, nobody knows which lane it is entering, and families there can go weeks or months without safe tap water.

- **Janakpuri, Delhi:** six months of black water. Engineers could not pinpoint where the sewage leaks in, and families bought cans even for bathing ([ThePrint, May 2026](https://theprint.in/ground-reports/black-water-panic-in-delhis-janakpuri-no-one-trusts-their-taps/2931635/)).
- **154 to 2,152 days** passed from the complaint to the new pipe in the files Delhi's auditors checked ([audit report, 2025](https://cag.gov.in/webroot/uploads/download_audit_report/2025/Delhi_PA-Report-on-3_DJB_English-069c2836793c603.23213132.pdf)).
- **Indore:** the judicial inquiry linked 22 deaths to the water and called them preventable ([The Wire, 2026](https://m.thewire.in/article/government/indore-water-contamination-deaths-judicial-commission-says-tragedy-was-preventable/amp)).

It happens where three things meet: sewage in the soil, a hole in an old pipe, and a pipe that stands empty most of the day, so that it sucks instead of pushing.

## What it does

The homes are the sensors. Every building has a website that counts how its taps look, and the water department has one that knows the pipes. Their agents ask each other, and this loop runs by itself:

1. **Find.** The answers show between which two buildings the water turns dirty.
2. **Close.** The street valve before that piece and the one after it close, not the tank of a whole area.
3. **Go round.** A backup pipe opens. If there is none, clean buildings nearby share their water and a tanker brings the rest.
4. **Ask again.** The next morning's answers check the step:

| The homes say | So |
|---|---|
| All clean | The right pipe is closed. Repair it |
| The first ones clean, those further on still dirty | There is a second leak, further on. Close that pipe too |
| Nothing changed | It was the wrong pipe. Open it, close the next likely one |
| Only one building dirty, its neighbours clean | Its own tank. The caretaker washes it |

5. **Dig a little.** The crew tests the closed pipe in the middle of what is left. Every test halves the search, so it digs up 16 metres and not 126.
6. **Close the case** only when the homes say clean, not when a repair is announced.

No step waits for a button. A valve moves only when the pipe is at least 90% sure and homes in more than one building, or one look at the street tap, agree. One person can never move one.

![Under the street in heavy rain: the sewer overflows into the soil around an old, cracked drinking water pipe](docs/leak.jpg)

**And SCADA?** With water quality sensors in every lane, a city should use those. Many have them only at the tanks. There SCADA shows that the water leaves the tank clean. Same Pipe shows where it turns dirty after that.

## Two sides

Residents know what comes out of the tap. The department knows where the pipes run. Only together do they find the leaking piece.

| Side | Site | What it is for |
|---|---|---|
| The city | https://same-pipe.vercel.app | A 3D model with 88 buildings, 3,575 homes and 88 pipes. Break one or two, switch on rain, look underground, watch the loop |
| Water department | https://same-pipe-waterworks.vercel.app | The duty desk: which pipe is closed and why, the way round, who needs drinking water, where the crew tests next, what happens if a pipe is closed for work, and which new pipes to build |
| Residents | https://same-pipe-gulmohar.vercel.app and [seven more](https://same-pipe.vercel.app/#sites) | Say how the tap looks, whether to drink the water, where to get clean water, and what the department does about it. In English and Hindi |
| The story | https://same-pipe.vercel.app/case/ | Five days on Tank Road, step by step, with a recorded run of the agents |

![The duty desk on day 3: one pipe closed, water comes round by Green Park, drinking water for 118 homes, and where the crew tests next](docs/desk.jpg)

![A building's page the same morning: do not drink from the tap, where to get drinking water, and what the department did](docs/building.jpg)

![The next morning two buildings are still dirty, so there is a second leak behind the first](docs/second.jpg)

## The way round

Every backup pipe is tried with real pressure before it opens. Of the ways that pass, the shortest is taken, and the page says why each other one was refused.

| Checked | Limit |
|---|---|
| Pressure at the weakest tap | 7 m or more |
| Pressure at night, in every pipe | 60 m in a new pipe. From 30 years on, a tenth more than it stands today |
| Speed of the water | 2 m a second, or it stirs up rust |
| Water in the helping tank | Enough for everyone for the day |
| Tanks | Never joined to each other |

The pressures are the same as in EPANET, the free program engineers use: at most 0.0001 m apart in the test city.

**Where there is no backup pipe,** it works out the cheapest ones to build, so that any one pipe can be closed and every home still gets water. In the model city that works for 55 of 88 pipes today. With 17 new pipes, 1,585 m together, and 9 valves it works for all 88. They are listed in the order that helps most homes for the money, with the city's own prices.

## Nagpur did this by hand

In August 2025 homes in two parts of Nagpur had dirty water for ten days. Crews cut off and cleaned one section after the other, laid temporary bypasses and sent tankers, until they found 6 to 11 metres of affected pipe near a sewage drain ([Nagpur Today](https://www.nagpurtoday.in/restoration-of-clean-water-supply-in-swawlambi-nagar-and-deendayal-nagar/)). Same Pipe is that loop, told where to begin by the homes.

The model city borrows Nagpur's layout: tanks that each feed their own area, a river from west to east, and the sewage treatment plant downstream. It is an invented city, and no leak is shown at a real place.

## Tested

240 simulated cases in each line, on the model city. Half of the leaks are drawn by risk, half anywhere.

| | Every leak found, only asking for 3 mornings | Every leak found, closing and asking again | A wrong pipe closed on the way | Mornings |
|---|---|---|---|---|
| 1 leak, 4 homes in each building answer | 99% | 100% | 2% | 3.9 |
| **2 leaks, 4 homes answer** | **86%** | **99.6%** | **0.4%** | **4.6** |
| 2 leaks, 2 homes answer | 78% | 95% | 2% | 7.2 |
| 2 leaks, half the buildings take part | 22% | 55% | 2% | 4.6 |
| 2 leaks, 3 washings in 10 fail | 86% | 99.6% | 5% | 4.7 |
| 2 leaks, the pipe map wrong for 1 place in 12 | 74% | 86% | 28% | 5.1 |
| 2 leaks, everything above at once | 16% | 53% | 18% | 7.4 |
| 3 leaks after heavy rain | 68% | 100% | 3% | 5.2 |

So it needs buildings that take part and a pipe map that is right. With one leak, closing the valve adds little to finding it. With two, it is what makes the second one visible. In 85 of 100 cases a home notices dirty water, and 10 of 100 call clean water dirty. Run it with `npm run sim:city`, in about a minute.

It has not been tried on a real pipe.

## On a building's page

One press on the glass that looks like your water is enough. The page counts it, asks the other sites, finds the place and writes the messages by itself. A person presses send.

**If the water still looks clear,** a resident can lay a chlorine strip beside its colour chart and take one photo of both. Sewage uses up chlorine before anyone sees it. The strip is read against the chart in the same picture, so the light and the brand matter little.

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

## How the agents work

Each site stands at its own address, with its own agent network and its own data. There is no central server.

| Site | Agent | Job |
|---|---|---|
| A building | Desk | Talks to residents, answers other sites |
| | Pipe tracer | Finds where the contamination enters. May ask up to four neighbours' agents and the water department's |
| | Message keeper | Writes warnings and letters. Sending always asks the visitor first |
| Water department | Duty desk | Explains what is closed and why, plans a closure, says what to build |
| | Building caller | Asks one building's own assistant |
| The city | Case guide | Knows the city, the method and the tests, and can break a pipe |
| | Building caller | Asks a building's or the department's assistant |

Every number comes from the site's code, never from the model. The visitor must agree before an agent on another website is asked. A building publishes only counts and times, in `water.json`, and the department publishes what it closed, in `works.json`. What happened near a building stays with its own assistant, and others learn it only by asking. No names, flats or phone numbers are collected or shared.

Three rules keep the answer right, even with a small language model:

- **The page decides whom to ask.** While two pipes are possible it holds back the numbers and names the neighbours beside those pipes.
- **Facts travel beside the words.** The neighbour's own code hands its notes over as `sly_data`, the kit's private channel between agents, so no model can change them. In our browser test the neighbours' models tell it wrong on purpose, and the right facts still arrive.
- **The page decides what the notes prove.** They enter the same calculation as the taps. If no neighbour saw anything, it says both pipes are still possible.

### A real run, recorded

![Who worked when in a 53 second run: the desk, the pipe tracer, the school's desk and Palm Grove's desk](docs/run.jpg)

A resident asked "Where does the contamination enter, and what do the neighbours say happened there?" Four agents on three websites answered it with a real 2 GB model, Gemma 4 E2B, on a laptop with a 4 GB graphics card. It took 53 seconds, 11 model calls, two permissions and two private hand-overs. [Watch it on the map](https://same-pipe-gulmohar.vercel.app/?run#assistant), or read [the whole record](src/site/run.json). `scripts/record.mjs` copies it from the kit's own event log and changes nothing. In this run a test script gave the permissions at once; a resident reads the question first.

### Other questions, with the same small model

Tried on 28 December 2026 on all three kinds of sites. Each was asked once or twice, so this shows that a 2 GB model can do it, not how often it will.

| Asked on | Question | What the assistants did |
|---|---|---|
| The city | Break the pipe before Mogra Lane and tell me what happens. | Broke it on the map, and told how it was found and which way the water came round |
| The city | Why does this work without a sensor in every street? | Said that the homes are the sensors, clean before the leak and dirty after it |
| The city | Ask the water department why it closed a pipe on day 3. | Asked the department's own assistant after permission, and gave the pipe, the time and the reason |
| Water department | We tested the closed pipe. It is dirty there. Where next? | Wrote the test down and named the next spot, 32 m along the pipe |
| Water department | Which buildings need the tanker? (Hindi) | Named both, with litres and homes for each |
| Water department | We have 5 lakh rupees, and one metre costs 2500. Which new pipes first? | Listed the pipes and valves that fit the money, in order |
| Water department | Ask Saraswati School what happened outside its gate. | Asked the school's own assistant after permission |
| A building | Where does the contamination enter, and what do the neighbours say? | Asked both neighbours after permission, and gave the place, the chance and what each one said |
| A building | Why did the department close a pipe near us, and where do we get drinking water? | Told which pipe and when, and the two nearest places with their distance |
| A building | My tap water is yellow and smells. Is it only my home? | Counted the tap, then said how many homes report the same, not to drink it and what to do until it is clean |

Four of these went wrong at first. The model read its own to-do list out to a resident, mixed up two buildings, and turned a test result round. So the pages now hand it finished sentences, and no instruction or open "if" that it could repeat.

### How a building works it out without a pipe map

![Three plans of the same town: pipes that could exist, the two that explain the homes' answers, and the one left after asking two neighbours](docs/method.jpg)

1. **Supply times.** Water reaches nearer buildings first, so each pair of buildings gets a chance of being joined by a pipe.
2. **Homes' answers.** 240 complete pipe maps are drawn from those chances. Each one is weighed by how well it explains who reports dirty water.
3. **What the neighbours' agents say.** A broken drain beside a pipe counts 8 times, a dug-up road 3 times, and "nothing happened" 0.6 times.

The assumptions stand at the top of [src/core/pipe.js](src/core/pipe.js), and the page of the five days prints them from there. The language model never calculates.

The sites run on the [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) kit in the browser, with the visitor's own AI key. One script builds all ten sites, and the pages work without a key.

### Tests of the parts

| Question | Result |
|---|---|
| Who gets warned? 100 invented towns per setting, random pipes, missing answers | A 250 m circle warns 56–58% of the homes with clean water, Same Pipe 8–14%. Homes with dirty water that are warned: 88–91% and 83–88% |
| What does asking two neighbours' agents add? 400 towns | One pipe named with at least 75% certainty: 9% before, 32% after, right in 89% of those |
| What do the "Water has come" presses add? 1,000 towns, times from memory 5 minutes off | The right place found: 78% before any press, 91% after a week |
| Is a chlorine strip read right? 4,000 drawn photos | Without chlorine: right 94%, asks for another photo 6%, wrong 0.3%. No real strips yet |

`npm run sim`, `npm run sim:asking`, `npm run sim:presses` and `npm run sim:strip` run them.

## Run it

You need Node 22 or newer.

```
npm install
npm run build
npm run serve
```

Open http://localhost:8100/ for the city, http://localhost:8109/ for the water department, or http://localhost:8103/ for Gulmohar Residency. The buildings are on ports 8101 to 8108, so each one is a separate site to the browser. To chat, add an AI key under "AI model settings", or point it at a model running on your own computer.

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

Change `hosts.json` to addresses you own and run `npm run deploy`, which gives each site its own Vercel project.

### Checks

```
npm test
node vendor/agentic-web/conformance/check_site.mjs http://localhost:8100/ --local-site
node tests/cross_site.mjs
```

The last two need the sites running. The second is the challenge's own conformance check. The city, a building and the water department pass it. Leave out `--local-site` to run it on a public address. The third opens Chrome and plays five conversations in which one site's agent asks the visitor, then another site's agent. It uses a scripted stand-in for the language model, so it checks the wiring and not how well a real model talks. In it the neighbours' models say something wrong, and the facts must arrive right.

## Where things are

- `src/core/` the calculations: pipes and arrival times, which piece leaks (`isolate.js`), pressure and ways round (`pressure.js`, `backup.js`), sharing water, the whole loop (`rescue.js`), the department's day (`works.js`), chlorine strip, messages
- `src/city/` the model city, and what the tests measured on it
- `src/site/` the pages: the city (`front.*`, `city/`), the water department (`works.*`, `desk.js`), a building (`index.html`, `app.js`), the five days (`case.*`), the agent networks (`network.mjs`)
- `src/site/town/` the live town of eight buildings: 3D, and a light drawing for computers without a graphics card
- `src/town/` the invented town, what each building publishes, and the department's log
- `src/live/` the small server of a real building's website
- `scripts/` build, serve, deploy, make the city, test it
- `vendor/agentic-web/` the kit, unchanged (Apache 2.0)

## Limits

- The city, the buildings and the answers are invented. Pipes, valves, backup pipes and crews are simulated. The websites, their agents and the calculations are real.
- It points to where to look and what to close. Only a lab test can say water is safe, and it never says so.
- It needs a map of the pipes, valves that work, and buildings that take part. Where the map is wrong, wrong valves close more often: 28 of 100 cases instead of fewer than 1.
- Where water comes once a day, one round takes one day.
- Not every street has a backup pipe. Then people share water and wait for a tanker until the repair.
- After water turns round in a pipe it can look brown for a while, so nothing is judged before the pipes are washed.
- "The water has come" is as good as the people who press it. When nobody does, the page shows the usual time and says so.
- A real building's website has been tried on one computer, with two buildings and made-up answers. An invented building and a real one are never worked out together, and a real one has no valves to move.
- Whoever has a building's link can answer for it. The page counts one answer for each browser and never more answers than homes.

## License

MIT for this project. The `vendor/agentic-web` folder keeps its own Apache 2.0 license. The pages also use [three.js](https://threejs.org) (MIT), [GSAP](https://gsap.com) (its own free licence) and the [Inter](https://github.com/rsms/inter) and [IBM Plex](https://github.com/IBM/plex) typefaces (Open Font License).
