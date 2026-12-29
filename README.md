# Same Pipe

**When sewage leaks into a street water pipe, the homes' websites and the water department's website find the pipe together, close it, and bring clean water round it.**

[**Be a resident**](https://same-pipe-gulmohar.vercel.app) · [Sit at the water department](https://same-pipe-waterworks.vercel.app) · [Open the whole city](https://same-pipe.vercel.app) · [Watch two websites' agents talk](https://same-pipe-gulmohar.vercel.app/?run#acted)

![A building's website: on the left its assistant has asked the school's assistant and says not to drink the water, on the right the live map shows the pipe between them, 94% sure, with its valves closed](docs/talk.jpg)

Ten websites, 28 agents, no central server. **No sign-up and no AI key needed.**

## Try it in one minute

1. Open [Gulmohar Residency](https://same-pipe-gulmohar.vercel.app) and tell its assistant: *"My tap water looks strange today, and I have a baby at home. Can I use it?"* It does not guess. It shows four glasses. Press **Brown**.
2. Its website asks seven others. Four answer at once, two ask their secretary, and the school is closed until eight. **Two pipes are still possible, 55% and 43%, so no valve moves.**
3. Your assistant wants to ask the school's. Press **Allow**. A drain broke on Gulmohar's side: **94%**. The leaking pipe's **valves close by themselves**.
4. Open the water department with the button above the map and press **"Start the backup supply"**. Clean water comes round to 118 homes.

Every visitor gets a morning of their own, and it is forgotten after six hours. Pressing the brown glass on the page tells the same story without a chat.

## The problem

Many street water pipes have no sensors. When sewage leaks into one, nobody knows which lane it is entering.

- **Janakpuri, Delhi:** six months of black water. Engineers could not pinpoint where the sewage leaks in ([ThePrint, May 2026](https://theprint.in/ground-reports/black-water-panic-in-delhis-janakpuri-no-one-trusts-their-taps/2931635/)).
- **Delhi's files:** 154 to 2,152 days from the complaint to the new pipe ([audit report, 2025](https://cag.gov.in/webroot/uploads/download_audit_report/2025/Delhi_PA-Report-on-3_DJB_English-069c2836793c603.23213132.pdf)).
- **Indore:** a judicial inquiry linked 22 deaths to the water and called them preventable ([The Wire, 2026](https://m.thewire.in/article/government/indore-water-contamination-deaths-judicial-commission-says-tragedy-was-preventable/amp)).

The answer exists, in pieces. Residents see what comes out of the tap. A guard saw who dug up the street. The water department knows where the pipes run. They share no system.

## The idea

**The homes are the sensors, and their websites ask each other.**

```mermaid
flowchart LR
  A["One home says<br/>its water is brown"] --> B["Its website asks<br/>all the others"]
  B --> C["The agents ask<br/>who saw something"]
  C --> D["The pipe's valves<br/>close by themselves"]
  D --> E["One click: clean<br/>water comes round"]
  E --> F["Next morning the<br/>homes are asked again"]
  F -->|"still dirty: a second leak"| B
```

Every way round is tried with real pressure before it opens. If no backup pipe reaches a building, clean buildings nearby share their water and a tanker brings the rest. The case closes when the homes say clean, not when a repair is announced.

| ![A building's page: what its website did by itself, step by step, from the first report to the closed valves](docs/building.jpg) | ![The duty desk: one pipe closed, 118 homes wait, and one button starts the backup supply through Green Park](docs/desk.jpg) |
|---|---|
| **A building's website,** in English and Hindi | **The water department's website** |

## Why it needs agents

The taps show *where* the water is dirty. Often two pipes fit, and what decides between them stands in somebody's notes, in their own words. This is from the logbook at the school's gate, where most entries are in Hindi:

| In the guard's logbook | What leaves the school |
|---|---|
| Class 6 made posters: keep the drain toward Shanti Kunj clean | nothing |
| **Outside Gate 2, on Gulmohar's side, the road was dug up for an internet cable. The workers broke the drain** | **A drain broke, on Gulmohar's side, day 1** |
| A girl from class 4 fell on the stairs. Her mother was called | nothing |
| Boys' toilet drain blocked. Sweeper cleared it | nothing |

At six in the morning nobody is there to ask. The school's agent is.

```mermaid
sequenceDiagram
  actor R as Resident
  participant G as Gulmohar's agents
  participant S as The school's agent
  participant B as The school's server
  R->>G: My water looks strange. Can I use it?
  G-->>R: Which glass looks like yours?
  R->>G: Brown
  Note over G: The page asks seven websites.<br/>Two pipes fit: 55% and 43%
  G-->>R: May I contact the school?
  R-->>G: Allow
  G->>S: Did anything happen in the street near you?
  S->>B: Look in our book
  Note over B: A language model reads the book here.<br/>Code checks what it found
  B-->>S: A drain broke, Gulmohar's side, day 1
  S-->>G: Only that
  Note over G: 94%. The valves close by themselves
  G-->>R: Do not drink it, not even boiled
```

- **Searching for words is not enough.** On 40 logbooks it had never seen, in Hindi, Marathi and English, the agent's reading was right 39 times. The one mistake was an entry that ordered the reader what to report. A word search was right 21 times and raised 19 false alarms. An open model that the school can run on its own computer was right 37 times, so the book never has to leave the house.
- **The book stays private.** It is read on the school's own server. Only what broke, on whose side and on which day goes out.
- **Nobody has to know whom to ask.** The agent picks the building that stands beside both pipes, and stops when the answer is clear.

**An agent can be wrong, so it never closes a valve.** That takes 90% certainty and three signs from two buildings, counted by code.

| Who | Decides |
|---|---|
| The agents | What to ask the visitor, whose agent to ask, which entries matter |
| The code | Whether the book really says so, how sure each pipe is, whether its valves close |
| People | Whether another website is asked, when the backup supply starts, when a warning goes out |

[Watch a recorded run on the map](https://same-pipe-gulmohar.vercel.app/?run#acted): three agents on two websites, 9 model calls, 23 seconds. [All agents and what else they answer](docs/agents.md)

## How it uses the open agentic web

Built on the [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) kit, unchanged. The challenge's own conformance check passes on the public addresses.

| In the specification | Here |
|---|---|
| A public network file | One on each of the ten sites, like [Gulmohar's](https://same-pipe-gulmohar.vercel.app/gulmohar_water.network.json), found through [its manifest](https://same-pipe-gulmohar.vercel.app/agent-manifest.json) |
| Agents that run in the visitor's browser | On every site. The city's site pays for a free model through [its own endpoint](src/live/model.mjs), so nobody needs a key. A visitor's own key or a model on their own computer works too |
| Agents that use the website | The same actions as the page's buttons: count a tap, trace the pipe, look in the book, start the backup supply |
| A small form when words are not enough | The four glasses in the chat |
| Review before something is done | Sending a warning and starting the backup supply first show what will happen, and wait for a yes |
| Agents that ask other websites | Buildings ask buildings and the water department, and the department asks buildings. The visitor allows each one |
| Websites that can be asked | Any site that speaks the specification can call these agents |
| Private context (`sly_data`) | What the school's code found travels beside the words, so no model can change it |

## Does it find the pipe?

240 simulated cases in each line, on a model city with 88 buildings, 3,575 homes and 88 pipes:

| | Every leak found, only asking | Every leak found, closing and asking again |
|---|---|---|
| 1 leak | 99% | 100% |
| **2 leaks** | **86%** | **100%** |
| 3 leaks after heavy rain | 68% | 100% |
| 2 leaks, only half the buildings take part | 22% | 60% |
| 2 leaks, the pipe map wrong for 1 place in 12 | 74% | 88% |

![The model city after a leak: the valves on both sides of it are closed, and white arrows show the way clean water comes round to 562 homes](docs/city.jpg)

Press any pipe in [the city](https://same-pipe.vercel.app) to break it, or let it try 100 times. The last two lines are what it needs: buildings that take part, and a pipe map that is right. The water pressures match EPANET, the free program water engineers use, to 0.0001 m. [All tests and what they assume](docs/tests.md)

## Take it for your own street

**Any building gets its own agentic website.** [Fill in a short form](https://same-pipe.vercel.app/add/): the building joins the model town at once, or you download a real website as a .zip, with a small server that needs only Node.

**For other builders,** in one file each:

- [`src/live/model.mjs`](src/live/model.mjs) lets visitors use your agents on free models without seeing your key. It moves on when one is slow or used up, and refuses other websites.
- [`scripts/record.mjs`](scripts/record.mjs) turns a real agent conversation into one that anybody can replay.
- [`tests/cross_site.mjs`](tests/cross_site.mjs) tests agents on several websites together, with neighbours whose models say something wrong on purpose.
- [`tests/books.json`](tests/books.json) has 80 invented logbooks with the right answers, to test whether a model reads what really happened.

## Run it

```
npm install
npm run build
npm run serve
```

It needs Node 22. The city is on http://localhost:8100/, the buildings on ports 8101 to 8108, the water department on 8109. [With a model on your own computer, two real buildings, putting it online](docs/run-it.md)

## Limits

- The city, the buildings, the logbooks and the answers are invented, and pipes, valves and crews are simulated. The websites, their agents and the calculations are real. It has not been tried on a real pipe.
- Only a lab test can say that water is safe, and it never says so.
- Where the pipe map is wrong, wrong valves close more often: 27 of 100 cases instead of 4. The next morning's answers open them again.
- Where water comes once a day, one round takes one day.
- With good sensors in every lane a city should use those. This is for the lanes that have none.
- The free model has a daily limit, and Google does not offer it to visitors in the European Economic Area, Switzerland and the UK. There the page plays the recorded run, or takes your own key. A real building needs a paid model or one on its own computer.
- Whoever has a building's link can answer for it. The page counts one answer for each browser and never more answers than homes.

## More

[How it works, step by step](docs/how-it-works.md) · [The agents](docs/agents.md) · [Tests](docs/tests.md) · [Run it and put it online](docs/run-it.md)

## License

MIT for this project. The `vendor/agentic-web` folder keeps its own Apache 2.0 license. The pages also use [three.js](https://threejs.org) (MIT), [GSAP](https://gsap.com) (its own free licence) and the [Inter](https://github.com/rsms/inter) and [IBM Plex](https://github.com/IBM/plex) typefaces (Open Font License).
