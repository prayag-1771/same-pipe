# How it works, in detail

[Back to the README](../README.md)

## The loop

The homes are the sensors. Every building has a website that counts how its taps look, and the water department has one that knows the pipes. One report starts all of them:

1. **One building reports bad water.** Its website asks all the other buildings' websites at once.
2. **A website that has an answer from the last two days replies at once,** good or bad. The others ask their secretary: a question comes up on the website and as a notification on the phone, and it can be sent on by WhatsApp or Telegram. The secretary looks at the tap at the gate and presses once. That is all anybody has to do.
3. **The answers show between which two buildings the water turns dirty.** Often two pipes still fit, because nobody can look at one of the taps. Then the assistant of the reporting building asks the assistant of the building beside both, which can look in its own book: did a drain break there, or was the street dug up? [How that works](agents.md)
4. **The street valves before and after that piece close by themselves.** The tank of the area stays open for everybody else.
5. **One click at the water department starts the backup supply.** The way round and its pressure are worked out by then. If there is no backup pipe, clean buildings nearby share their water and a tanker brings the rest.
6. **The next morning the homes are asked again,** and their answers check the step:

| The homes say | So |
|---|---|
| All clean | The right pipe is closed. Repair it |
| The first ones clean, those further on still dirty | There is a second leak, further on. Close that pipe too |
| Nothing changed | It was the wrong pipe. Open it, close the next likely one |
| Only one building dirty, its neighbours clean | Its own tank. The caretaker washes it |

7. **Dig a little.** The crew tests the closed pipe in the middle of what is left. Every test halves the search, so it digs up 16 metres and not 126.
8. **Close the case** only when the homes say clean, not when a repair is announced.

![The next morning two buildings are still dirty, so there is a second leak behind the first](second.jpg)

## When a valve moves by itself

The pipe has to be at least 90% sure, and three signs have to agree, from two buildings or with a dirty tap at a gate among them. A home that says dirty is one sign, and a secretary who sees it at the gate is two. Below 98% it first asks for one more look at a gate tap, if anybody is left to ask. One person can never move a valve, and neither can a language model.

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

**Where there is no backup pipe,** it works out the cheapest ones to build, so that any one pipe can be closed and every home still gets water. In the model city that works for 55 of 88 pipes today. With 17 new pipes, 1,585 m together with a valve at each end, and 9 more valves in the old pipes it works for all 88. They are listed in the order that helps most homes for the money, with the city's own prices.

## Why the water gets dirty

It happens where three things meet: sewage in the soil, a hole in an old pipe, and a pipe that stands empty most of the day, so that it sucks instead of pushing.

![Under the street in heavy rain: the sewer overflows into the soil around an old, cracked drinking water pipe](leak.jpg)

## And SCADA?

With water quality sensors in every lane, a city should use those. Many have them only at the tanks. There SCADA shows that the water leaves the tank clean. Same Pipe shows where it turns dirty after that.

## Nagpur did this by hand

In August 2025 homes in two parts of Nagpur had dirty water for ten days. Crews cut off and cleaned one section after the other, laid temporary bypasses and sent tankers, until they found 6 to 11 metres of affected pipe near a sewage drain ([Nagpur Today](https://www.nagpurtoday.in/restoration-of-clean-water-supply-in-swawlambi-nagar-and-deendayal-nagar/)). Same Pipe is that loop, told where to begin by the homes.

The model city borrows Nagpur's layout: tanks that each feed their own area, a river from west to east, and the sewage treatment plant downstream. It is an invented city, and no leak is shown at a real place.

## On a building's page

One press on the glass that looks like your water is enough, or one sentence to the assistant, in Hindi or English. The page counts it, asks the other sites, finds the place and writes the warning by itself, and shows each step with its time. The assistant's talk stands beside the live map. A person presses send.

**If the water still looks clear,** a resident can lay a chlorine strip beside its colour chart and take one photo of both. Sewage uses up chlorine before anyone sees it. The strip is read against the chart in the same picture, so the light and the brand matter little.

### When another building asks

A website that has no answer from the last two days asks its secretary. It is only a question, so nobody is warned before anything is known: "Gulmohar Residency asks: how is your water? Look at the tap at your gate and press once."

- **On the website** it comes up over the page, with the four glasses. Whoever closes it finds it again as a line at the top.
- **On the phone** it always comes as a notification with two buttons, "Clear" and "Brown". The press counts without opening the page. In our test it arrived 1.3 seconds after the report, with the page closed.
- **By WhatsApp or Telegram** it can be sent on to somebody else who stands at the gate. The message opens with the question and two links, and a tap on one of them is the answer. A number written there stays in the browser.

![Another building's website asks its secretary: how is your water? Four glasses to press, and beside them the same question on the secretary's phone, as a notification, in WhatsApp and in Telegram](question.jpg)

Until the pipe is found, the pages of the other buildings say "Look at your water first", and not that all is well. A question that nobody answers counts as unknown, never as clean.

### "The water has come"

Where water runs for an hour a day, everyone waits for it. So a building's page has a button for whoever sees it first: "Water has come".

- **The next buildings know it is on its way.** Ashirwad Apartments reads "Water is on its way, here at about 06:21. It came to Saraswati School at 06:04." If the whole supply is late, every time moves with it.
- **If the water is dirty, the caretaker's message says to close the valve now**, minutes before it arrives.
- **The pipe map gets better every day.** The map is worked out from arrival times, and people remember those badly. The presses put them right, even when the supply is late on some days or somebody presses at a wrong time.

This gives people a reason to open the page on ordinary days, so it is already in use on the day the water turns brown.

## Any building can join

The [form](https://same-pipe.vercel.app/add/) asks the building's name, how many homes it has, which building it stands next to and when its water comes. Then there are two ways.

- **Try it in Motipura.** The new building's page opens at once in the invented town. It asks the eight buildings' websites, stands on the live model as the ninth building, and says by when to close the valve. Everything the page needs is in its link, so there is no account and nothing is stored. A neighbour's page asks its residents before it adds a newcomer.
- **Get a real website.** The form hands over a .zip with the whole website and a small server for it. It needs Node 22 and nothing else. The server counts what the homes say, keeps the counts for 14 days, and publishes them for the neighbours. It asks their websites by itself after a report, and rings its own secretary when one of them asks. Only people who opened the building's own link can answer, and it asks for no name, flat or phone number.

A building does not have to wait for its neighbours. Alone, its page counts its homes, says when the water came and writes the warning and the letter. It does not guess what it cannot know: it says that the dirt can come from the street pipe or from the building's own tank, and asks somebody to look at the street tap. Each neighbour that joins makes the place clearer, and every page has a ready message to invite one.

An invented building and a real one are never worked out together.

![The form: a new building, Rose Villa, next to Ashirwad Apartments, and the pipe it probably gets its water from](add.jpg)
