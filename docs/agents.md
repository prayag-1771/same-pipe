# The agents, in detail

[Back to the README](../README.md)

Each site stands at its own address, with its own agent network and its own data. There is no central server.

| Site | Agent | Job |
|---|---|---|
| A building | Desk | Talks to residents, counts their taps, answers other websites, looks in the building's own book for them |
| | Pipe tracer | Finds out which pipe leaks. Chooses whose assistant to ask. Can also ask the water department's |
| | Message keeper | Writes warnings and letters. Sending always asks the visitor first |
| Water department | Duty desk | Explains what is closed and why, starts the backup supply after a yes, plans a closure, says what to build |
| | Building caller | Asks one building's own assistant |
| The city | Case guide | Knows the city, the method and the tests, and can break a pipe |
| | Building caller | Asks a building's or the department's assistant |

## One morning, one sentence

*"My tap water looks strange today, and I have a baby at home. Can I use it?"*

1. **The desk does not guess.** "Strange" is not a colour, so it shows four glasses to press, with the kit's small form.
2. **Brown.** It counts the tap with the same action as the button on the page. The page's code then asks the seven other websites, and two secretaries look at their taps.
3. **Two pipes fit, 55% and 43%.** The page tells the pipe tracer who stands beside these pipes, and holds back the decision. The tracer picks the school, which stands beside both. The visitor allows it.
4. **The school's desk looks in the guard's book.** The school is closed at this hour. Its own server reads the book, and one line comes back: a drain broke, on Gulmohar's side, day 1.
5. **The page counts it: 94%.** The water department's server closes the valves of that pipe by itself.
6. **The desk answers:** do not drink it, not even boiled. Which pipe leaks, and that it is closed. The warning for the other homes is written and waits for a yes.

It works the same in Hindi. With a free model it takes 20 to 50 seconds, most of it the model's own time. The websites need about one second to ask each other.

## Reading somebody's book, and getting it right

People write down everything, as they like: a poster about drains, a blocked toilet, a child who fell, and among them the drain that broke. So a language model reads the book. What it says is checked, because a model can be wrong.

- **It is read on the building's own server** ([reader.mjs](../src/live/reader.mjs)). The book never reaches the other website or the visitor's browser.
- **The model only describes the entries:** in the street or inside, whether it really happened, whether a drain broke or the street was dug up, and beside which neighbour. It is not asked what counts.
- **The code decides what counts** ([notes.js](../src/core/notes.js)). An entry needs a word for a drain or for digging in it. It counts for a side only when that neighbour's name stands in the entry. So a model can overlook something, but it can add nothing that the book does not say.
- **Only what, whose side and which day leave.** They travel beside the words from one site's code to the other's, as `sly_data`, the kit's private channel. No model can change them. The school's server checks them once more before they count.
- **When no model answers,** an earlier reading of the same book stands in. Without one the book stays shut.

How well does it read? 80 invented books, in Hindi, Marathi, Hindi written in English letters, and English. 40 were used to improve the instructions, and 40 were kept aside until those were final:

| The 40 books it had never seen | Right | False alarms |
|---|---|---|
| Search for words like "drain" and "dug" | 21 | 19 |
| Gemini 3.5 Flash-Lite | 39 | 1 |
| Gemini 3.1 Flash-Lite, a smaller model | 39 | 1 |
| GPT-OSS 20B, an open model that anybody can run | 37 | 2 |

The last line matters most for a real school. That model runs on a computer with 16 GB of memory, so the book can be read without leaving the house. On these websites it is the second reader, for when Google's is busy.

All three fell for the same entry, which told the reader what to report. Such an entry can tip the scale between two pipes that already fit, but without dirty taps in two buildings no valve closes. The next morning's answers would open it again.

`npm run books` shows every book that was read wrong. With `GEMINI_KEY` or `GROQ_KEY` set, `node scripts/read_books.mjs unseen <model>` reads them again.

## Three rules that keep the answer right

They hold even with a small language model:

- **The page says whom it makes sense to ask.** While two pipes are possible it holds back the decision and names the buildings beside those pipes.
- **Facts travel beside the words.** In our browser test the neighbours' models tell it wrong on purpose, and the right facts still arrive.
- **The page does the arithmetic.** What a building told enters the same calculation as the taps. The language model never calculates, and never closes a valve.

A building publishes only counts and times, in `water.json`, and the department publishes what it closed, in `works.json`. These numbers travel by themselves, without a model. No names, flats or phone numbers are collected or shared.

## No key needed

The city's website pays for a free model through [one small function](../src/live/model.mjs), as the specification allows. The key stays on the server.

- It answers only the assistants of these ten websites, and counts how much one visitor asks.
- It has three models. When one is used up, slow or silent, the next one is asked, and the first answer counts.
- Google does not offer its free service to visitors in the European Economic Area, Switzerland and the UK. There, and when the day's questions are used up, the page plays the recorded run. A visitor's own key goes straight to their own provider.
- People at Google may read what is typed into the free service. So every chat says to type nothing private. A real building needs a paid model, or one on its own computer.

## A real run, recorded

![The recorded run second by second: Gulmohar's desk and its pipe tracer, the school's desk, and the school's own server reading the guard's book](run.jpg)

Three agents on two websites found out which of the two pipes leaks, with Gemini 3.5 Flash-Lite, on 29 December 2026. 23 seconds, 9 model calls, one permission, one private hand-over. [Watch it on the map](https://same-pipe-gulmohar.vercel.app/?run#acted), see [every step](https://same-pipe.vercel.app/case/#run), or read [the whole record](../src/site/run.json).

| Second | What happens |
|---|---|
| 0 | The desk hands the question to the pipe tracer |
| 5 | The page's code says: two pipes, and the school stands beside both |
| 7 | The tracer asks the school's assistant |
| 8 | The school's server reads the book |
| 13 | What it found goes from the school's code to Gulmohar's code |
| 19 | The school's assistant answers in words |
| 20 | The page counts it: 94%. The valves close |
| 23 | The answer |

[`scripts/record.mjs`](../scripts/record.mjs) copies it from the kit's own event log and changes nothing. In this run a test script gave the permission at once. A resident reads the question first.

**It also runs with no cloud at all.** On 25 December, in an earlier version of the story, Gemma 4 E2B, a 2 GB model, found the pipe on a laptop with a 4 GB graphics card, in 53 seconds and 11 model calls ([that record](run-2026-12-25.json)).

## Other questions

Asked with the same model on 29 December 2026. Before an assistant starts something, sends something or asks another website's assistant, the visitor says yes.

| Where | Question | Seconds | What it did |
|---|---|---|---|
| City | "Break the pipe before Mogra Lane and tell me what happens." | 6 | Broke it. The right pipe was found and closed, and clean water came through a backup pipe |
| City | "Ask the water department why it closed a pipe on day 3." | 15 | Asked its assistant: homes reported dirty water, and the school's assistant told of a broken drain. 94% sure |
| Water department | "किन इमारतों को टैंकर चाहिए?" (Which buildings need a tanker?) | 7 | Named the three, in Hindi: 78 homes, 3,120 litres |
| Water department | "We tested the closed pipe. It is dirty there. Where next?" | 6 | Noted the test and gave the next spot: 32 m after Saraswati School, 63 m of pipe left |
| Water department | "We have 5 lakh rupees, and one metre costs 2500. Which new pipes first?" | 7 | Named two pipes, 145 m for ₹3,62,500, plus 11 valves. Then 66 of 88 pipes can be closed, up from 55 |
| Water department, live | "Start the backup supply." | 4 | Asked for a yes, then started it for 118 homes |
| Building | "Why did the department close a pipe near us, and where do we get drinking water?" | 5 | It leaks, 94% sure. Drinking water is at Palm Grove, 139 m away |
| Building, live | "My tap water is yellow and smells. Is it only my home?" | 65 | Do not drink it, not even boiled. It asked three other websites, each after a yes: two more buildings are dirty, and one pipe stands at 67%. Too little to close a valve |
| Building, live | "Has anybody answered yet, and what do we do now?" | 25 | Asked the school's assistant after a yes. That settled the pipe, and the valves closed |
| Building, live | "Yes, send it to every home." | 12 | Showed the warning in a window, waited for the yes, then sent it to all 32 homes |
| Building | "पानी आ गया" (The water has come) | 4 | Noted the time, in Hindi, and told when the next three buildings can expect it |

## How a building works it out without a pipe map

![Three plans of the same town: pipes that could exist, the two that explain the homes' answers, and the one left after asking two neighbours](method.jpg)

1. **Supply times.** Water reaches nearer buildings first, so each pair of buildings gets a chance of being joined by a pipe.
2. **Homes' answers.** 240 complete pipe maps are drawn from those chances. Each one is weighed by how well it explains who reports dirty water.
3. **What the neighbours' agents say.** A broken drain beside a pipe counts 8 times, a dug-up road 3 times, and "nothing happened" 0.6 times.

The assumptions stand at the top of [src/core/pipe.js](../src/core/pipe.js), and the page of the five days prints them from there. The water department has the real pipe map, so its result stands above this one.
