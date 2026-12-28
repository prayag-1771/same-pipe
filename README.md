# Same Pipe

**Sewage leaks into a street water pipe. The homes' websites and the water department's website find the pipe together, close it, and bring clean water round it.**

[**Open the city**](https://same-pipe.vercel.app) · [Be a resident](https://same-pipe-gulmohar.vercel.app) · [Sit at the water department](https://same-pipe-waterworks.vercel.app) · [Watch the agents talk](https://same-pipe-gulmohar.vercel.app/?run#assistant)

![The model city after a leak: the valves on both sides of it are closed, and white arrows show the way clean water comes round to 562 homes](docs/city.jpg)

Ten websites, 28 agents, no central server. No sign-up, and everything except the chat works without an AI key.

## Try it in one minute

1. Open [Gulmohar Residency](https://same-pipe-gulmohar.vercel.app) and press **the brown glass**. That is one home reporting bad water.
2. Watch **"What happened by itself"**: its website asks seven others. Five answer at once. Two ask their secretary, on the page and on the phone.
3. Press **"Let them answer"**, or open their websites in another tab and press a glass there. The leaking pipe is found, and **its valves close by themselves**.
4. Open [the water department](https://same-pipe-waterworks.vercel.app) from the link on the page and press **"Start the backup supply"**. Clean water comes round to 118 homes.

Every visitor gets a morning of their own, and it is forgotten after six hours.

## The problem

Many street water pipes have no sensors. When sewage leaks into one, nobody knows which lane it is entering.

- **Janakpuri, Delhi:** six months of black water. Engineers could not pinpoint where the sewage leaks in ([ThePrint, May 2026](https://theprint.in/ground-reports/black-water-panic-in-delhis-janakpuri-no-one-trusts-their-taps/2931635/)).
- **Delhi's files:** 154 to 2,152 days from the complaint to the new pipe ([audit report, 2025](https://cag.gov.in/webroot/uploads/download_audit_report/2025/Delhi_PA-Report-on-3_DJB_English-069c2836793c603.23213132.pdf)).
- **Indore:** a judicial inquiry linked 22 deaths to the water and called them preventable ([The Wire, 2026](https://m.thewire.in/article/government/indore-water-contamination-deaths-judicial-commission-says-tragedy-was-preventable/amp)).

The answer exists, in halves. Residents know what comes out of the tap. Neighbours know who dug up the street. The water department knows where the pipes run. They share no system.

## The idea

**The homes are the sensors, and their websites ask each other.**

```mermaid
flowchart LR
  A["One home presses<br/>the brown glass"] --> B["Its website asks<br/>all the others"]
  B --> C["The pipe between the last clean<br/>and the first dirty building leaks"]
  C --> D["Its valves close<br/>by themselves"]
  D --> E["One click:<br/>clean water comes round it"]
  E --> F["Next morning the homes<br/>are asked again"]
  F -->|"still dirty further on:<br/>a second leak"| C
  F -->|all clean| G["Repair, then<br/>close the case"]
```

| Step | Who does it |
|---|---|
| Report bad water, look at a tap, send a warning | People. One press each |
| Ask the others, find the pipe, close its valves, work out the way round | The websites, by themselves |
| Start the backup supply | One click at the water department |
| Say that it is over | The homes, not the repair crew |

One person can never move a valve: the pipe has to be 90% sure, and three signs from two buildings have to agree. Every way round is tried with real pressure before it opens. If no backup pipe reaches a building, clean buildings nearby share their water and a tanker brings the rest.

| ![A building's page: what its website did by itself, from the first report at 06:10 to the new water at 06:24](docs/building.jpg) | ![The duty desk: one pipe closed, water comes round by Green Park, and where the crew tests next](docs/desk.jpg) |
|---|---|
| **A building's website,** in English and Hindi | **The water department's website** |

## Why it needs agents on many websites

No single website can solve this, and nobody would hand all of it to one app. Each building keeps its own data and answers for itself.

| Who | Knows | Tells the others |
|---|---|---|
| A building's website | How its taps look, when its water came | Counts and times, never who answered |
| Its agent | What happened in its street, like digging or a broken drain | Only when another website's agent asks, and only after the visitor says yes |
| The water department's agent | The pipes, the valves, the backup pipes | What is closed and why, and which way water comes |

The taps alone often leave two pipes possible. Then a neighbour's agent decides it:

```mermaid
sequenceDiagram
  actor R as Resident
  participant T as Gulmohar's agents
  participant S as Saraswati School's agent
  participant P as Palm Grove's agent
  R->>T: Where does the dirt get in?
  Note over T: Two pipes fit, 47% and 32%.<br/>The page names the neighbours to ask
  T-->>R: May I ask these two websites?
  R-->>T: Yes
  par
    T->>S: Did anything happen near you?
    S-->>T: The road was dug up at Gate 2,<br/>and the crew hit the drain
  and
    T->>P: Did anything happen near you?
    P-->>T: Nothing
  end
  Note over T: The page counts both answers: 89%
  T-->>R: The pipe from the school. Do not drink
```

This is a real run with a real model: four agents, three websites, 11 model calls, 40 seconds. [Watch it on the map](https://same-pipe-gulmohar.vercel.app/?run#assistant), no key needed.

**Three rules keep the answer right, even with a small model.** The page decides whom to ask. Facts travel beside the words, from one site's code to the other's, so no model can change them. And the page does the arithmetic: the model never calculates.

[All agents, more questions they answered, and the method](docs/agents.md)

## How it uses the open agentic web

Built on the [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) kit, unchanged. The challenge's own conformance check passes.

| In the specification | Here |
|---|---|
| A public network file | One on each of the ten sites, like [Gulmohar's](https://same-pipe-gulmohar.vercel.app/gulmohar_water.network.json), found through [its manifest](https://same-pipe-gulmohar.vercel.app/agent-manifest.json) |
| Agents that run in the visitor's browser | On every site, with the visitor's own key or a model on their own computer |
| Agents that use the website | The same actions as the page's buttons: count a tap, trace the pipe, start the backup supply |
| Agents that ask other websites | Buildings ask buildings and the water department, and the department asks buildings. The visitor allows each one |
| Websites that can be asked | Any site that speaks the specification can call these agents |
| Private context (`sly_data`) | A neighbour's facts, and which morning is being asked about |
| Actions that cannot be undone | Sending a warning and starting the backup supply always ask first |

## Does it find the pipe?

240 simulated cases in each line, on a model city with 88 buildings, 3,575 homes and 88 pipes:

| | Every leak found, only asking | Every leak found, closing and asking again |
|---|---|---|
| 1 leak | 99% | 100% |
| **2 leaks** | **86%** | **100%** |
| 3 leaks after heavy rain | 68% | 100% |
| 2 leaks, only half the buildings take part | 22% | 60% |
| 2 leaks, the pipe map wrong for 1 place in 12 | 74% | 88% |

The last two lines are what it needs: buildings that take part, and a pipe map that is right. The water pressures match EPANET, the free program water engineers use, to 0.0001 m. [All tests and what they assume](docs/tests.md)

## Take it for your own street

- **Any building gets its own agentic website.** [Fill in a short form](https://same-pipe.vercel.app/add/): the building joins the model town at once, or you download a real website as a .zip, with a small server that needs only Node.
- **For other builders:** [`scripts/record.mjs`](scripts/record.mjs) turns a real agent conversation into one that anybody can replay without a key, and [`tests/cross_site.mjs`](tests/cross_site.mjs) tests agents on several websites together, with neighbours whose models say something wrong on purpose.

## Run it

```
npm install
npm run build
npm run serve
```

It needs Node 22. The city is on http://localhost:8100/, the buildings on ports 8101 to 8108, the water department on 8109. [A model on your own computer, two real buildings, putting it online](docs/run-it.md)

## Limits

- The city, the buildings and the answers are invented, and pipes, valves and crews are simulated. The websites, their agents and the calculations are real. It has not been tried on a real pipe.
- Only a lab test can say that water is safe, and it never says so.
- Where the pipe map is wrong, wrong valves close more often: 27 of 100 cases instead of 4. The next morning's answers open them again.
- Where water comes once a day, one round takes one day.
- With good sensors in every lane a city should use those. This is for the lanes that have none.
- A notification needs a browser with a push service. On an iPhone the page has to be on the home screen first.
- Whoever has a building's link can answer for it. The page counts one answer for each browser and never more answers than homes.

## More

[How it works, step by step](docs/how-it-works.md) · [The agents](docs/agents.md) · [Tests](docs/tests.md) · [Run it and put it online](docs/run-it.md)

## License

MIT for this project. The `vendor/agentic-web` folder keeps its own Apache 2.0 license. The pages also use [three.js](https://threejs.org) (MIT), [GSAP](https://gsap.com) (its own free licence) and the [Inter](https://github.com/rsms/inter) and [IBM Plex](https://github.com/IBM/plex) typefaces (Open Font License).
