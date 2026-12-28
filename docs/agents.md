# The agents, in detail

[Back to the README](../README.md)

Each site stands at its own address, with its own agent network and its own data. There is no central server.

| Site | Agent | Job |
|---|---|---|
| A building | Desk | Talks to residents, answers other sites |
| | Pipe tracer | Finds where the contamination enters. May ask up to four neighbours' agents and the water department's |
| | Message keeper | Writes warnings and letters. Sending always asks the visitor first |
| Water department | Duty desk | Explains what is closed and why, starts the backup supply after a yes, plans a closure, says what to build |
| | Building caller | Asks one building's own assistant |
| The city | Case guide | Knows the city, the method and the tests, and can break a pipe |
| | Building caller | Asks a building's or the department's assistant |

## Two ways of asking

The numbers travel by themselves: after a report, a website's own code reads what every other website publishes and leaves the question with those that have no answer. The assistants talk when a person wants to know more, for example what happened beside a pipe. The kit asks the visitor before an agent on another website is called, so that part waits for a yes.

Every number comes from the site's code, never from the model. A building publishes only counts and times, in `water.json`, and the department publishes what it closed, in `works.json`. What happened near a building stays with its own assistant, and others learn it only by asking. No names, flats or phone numbers are collected or shared.

## Three rules that keep the answer right

They hold even with a small language model:

- **The page decides whom to ask.** While two pipes are possible it holds back the numbers and names the neighbours beside those pipes.
- **Facts travel beside the words.** The neighbour's own code hands its notes over as `sly_data`, the kit's private channel between agents, so no model can change them. In our browser test the neighbours' models tell it wrong on purpose, and the right facts still arrive.
- **The page decides what the notes prove.** They enter the same calculation as the taps. If no neighbour saw anything, it says both pipes are still possible.

## A real run, recorded

![Who worked when in a 40 second run: the desk, the pipe tracer, and the desks of Saraswati School and Palm Grove at the same time](run.jpg)

A resident asked "Where does the contamination enter, and what do the neighbours say happened there?" Four agents on three websites answered it with a real model, Gemini 3.5 Flash-Lite, on 28 December 2026. It took 40 seconds, 11 model calls, two permissions and two private hand-overs. [Watch it on the map](https://same-pipe-gulmohar.vercel.app/?run#assistant), or read [the whole record](../src/site/run.json). `scripts/record.mjs` copies it from the kit's own event log and changes nothing. In this run a test script gave the permissions at once; a resident reads the question first.

**It also runs with no cloud at all.** Three days earlier Gemma 4 E2B, a 2 GB model, answered the same question on a laptop with a 4 GB graphics card, in 53 seconds and 11 model calls ([that record](run-2026-12-25.json)).

## Other questions

Asked with the same model on 28 December 2026. Before an assistant starts something or asks another website's assistant, the visitor says yes. The answer about new pipes is from the second try: the first gave only the totals, so the page now hands the pipes over by name.

| Where | Question | What it did |
|---|---|---|
| City | "Break the pipe before Mogra Lane and tell me what happens." | Broke it. The right pipe was found, and clean water came through a backup pipe |
| City | "Ask the water department why it closed a pipe on day 3." | Asked its assistant: the pipe between Saraswati School and Gulmohar Residency, 94% sure, from three signs in two buildings |
| Water department | "किन इमारतों को टैंकर चाहिए?" (Which buildings need a tanker?) | Named the three, in Hindi |
| Water department | "We tested the closed pipe. It is dirty there. Where next?" | Noted the test and gave the next spot: 32 m after Saraswati School, 63 m of pipe left |
| Water department | "We have 5 lakh rupees, and one metre costs 2500. Which new pipes first?" | Named two pipes, 145 m for ₹3,62,500. Then 66 of 88 pipes could be closed, up from 55 |
| Water department, live | "Start the backup supply." | Asked for a yes, then started it for 118 homes |
| Building | "Why did the department close a pipe near us, and where do we get drinking water?" | Asked both neighbours' assistants: a road was dug up at the school's Gate 2 on day 1, and a drain was hit. Water is at the school, 126 m away, and at Palm Grove, 139 m |
| Building, live | "My tap water is yellow and smells. Is it only my home?" | Counted it and told what the other seven websites say: five clear, two still being asked. Boil the water |
| Building, live | "Has anybody answered yet, and what do we do now?" | Said who had answered and who had not yet, and to boil the water |
| Building | "पानी आ गया" (The water has come) | Noted the time and told when the next three buildings can expect it |

## How a building works it out without a pipe map

![Three plans of the same town: pipes that could exist, the two that explain the homes' answers, and the one left after asking two neighbours](method.jpg)

1. **Supply times.** Water reaches nearer buildings first, so each pair of buildings gets a chance of being joined by a pipe.
2. **Homes' answers.** 240 complete pipe maps are drawn from those chances. Each one is weighed by how well it explains who reports dirty water.
3. **What the neighbours' agents say.** A broken drain beside a pipe counts 8 times, a dug-up road 3 times, and "nothing happened" 0.6 times.

The assumptions stand at the top of [src/core/pipe.js](../src/core/pipe.js), and the page of the five days prints them from there. The language model never calculates.
