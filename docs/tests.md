# What was tested

[Back to the README](../README.md)

It has not been tried on a real pipe. Everything below is a simulation, and says what it assumes.

## The whole loop, on the model city

240 simulated cases in each line. Half of the leaks are drawn by risk, half anywhere.

| | Every leak found, only asking for 3 mornings | Every leak found, closing and asking again | A wrong pipe closed on the way | Mornings |
|---|---|---|---|---|
| 1 leak, 4 homes in each building answer | 99% | 100% | 2% | 4.1 |
| **2 leaks, 4 homes answer** | **86%** | **100%** | **4%** | **5.0** |
| 2 leaks, 2 homes answer | 78% | 95% | 8% | 7.6 |
| 2 leaks, half the buildings take part | 22% | 60% | 3% | 4.7 |
| 2 leaks, 3 washings in 10 fail | 86% | 100% | 12% | 5.2 |
| 2 leaks, the pipe map wrong for 1 place in 12 | 74% | 88% | 27% | 5.6 |
| 2 leaks, everything above at once | 16% | 55% | 23% | 7.1 |
| 3 leaks after heavy rain | 68% | 100% | 6% | 5.5 |

So it needs buildings that take part and a pipe map that is right. With one leak, closing the valve adds little to finding it. With two, it is what makes the second one visible.

What the cases assume: 85 of 100 homes notice dirty water, and 10 of 100 call clean water dirty. When the first bad water is reported, 7 of 10 websites have an answer from the last two days, and 9 of 10 of the other secretaries press. Run it with `npm run sim:city`, in about a minute.

## The parts

| Question | Result |
|---|---|
| Who gets warned? 100 invented towns per setting, random pipes, missing answers | A 250 m circle warns 56–58% of the homes with clean water, Same Pipe 8–14%. Homes with dirty water that are warned: 88–91% and 83–88% |
| What does asking two neighbours' agents add? 400 towns | One pipe named with at least 75% certainty: 9% before, 32% after, right in 89% of those |
| What do the "Water has come" presses add? 1,000 towns, times from memory 5 minutes off | The right place found: 78% before any press, 91% after a week |
| Does a language model read a guard's book right? 40 invented books it had never seen, in Hindi, Marathi and English | Right: 39 of 40, one false alarm. An open model that a school can run on its own computer: 37 of 40, two. A search for words: 21 of 40, 19 false alarms. [More](agents.md#reading-somebodys-book-and-getting-it-right) |
| Is a chlorine strip read right? 4,000 drawn photos | Without chlorine: right 94%, asks for another photo 6%, wrong 0.3%. No real strips yet |

`npm run sim`, `npm run sim:asking`, `npm run sim:presses`, `npm run books` and `npm run sim:strip` run them.

## The websites

```
npm test
node vendor/agentic-web/conformance/check_site.mjs http://localhost:8100/ --local-site
node tests/cross_site.mjs
```

`npm test` runs 182 small tests of the calculations, the servers and what surrounds the language model.

One of them came from the public websites. The host runs several copies of each small server, and for up to two seconds after a press, one reading in four still showed the older state. So the water department sometimes looked too early. Now every file has a stamp, and nobody accepts an older one than they have seen. The test plays 30 mornings at random moments, with copies that are late.

The last two need the sites running (`npm run serve`). The second is the challenge's own conformance check. All ten websites pass it on their public addresses. There a real model also accepts the page's request. Leave out `--local-site` to run it on a public address.

The third opens Chrome and plays conversations in which one site's agent asks the visitor, then another site's agent: five on the recorded days, and with `--live` a whole live morning in five steps, from the first press on the brown glass to the backup supply. It uses a scripted stand-in for the language model, so it checks the wiring and not how well a real model talks. In it the neighbours' models say something wrong, and the facts must arrive right. No word of the school's book may show up on another website. `SITE`, `FRONT` and `DESK` point it at other addresses, and it passes on the public ones too.
