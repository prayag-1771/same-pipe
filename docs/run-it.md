# Run it, and put it online

[Back to the README](../README.md)

You need Node 22 or newer.

```
npm install
npm run build
npm run serve
```

Open http://localhost:8100/ for the city, http://localhost:8109/ for the water department, or http://localhost:8103/ for Gulmohar Residency. The buildings are on ports 8101 to 8108, so each one is a separate site to the browser.

To chat without typing a key, start it with a free key from Google AI Studio: `GEMINI_KEY=… npm run serve`. It stays on the server. With a free Groq key in `GROQ_KEY` as well, an open model helps to read the buildings' books. Or add a key of your own under "AI model settings" on the page, or point that at a model running on your own computer. Without any of these everything but the chat works, and the recorded run plays.

## With a model on your own computer

The run of 25 December took 53 seconds with the model warm. The first question after starting it takes about 100 seconds, which is longer than the kit's 90 second limit for one message, so ask something small first.

It ran in llama.cpp's `llama-server`:

```
llama-server --model gemma-4-e2b-it-qat.gguf --alias gemma4:e2b-it-qat --port 11501 \
  -c 20480 -np 4 -kvu -ngl 99 --jinja --reasoning on --reasoning-budget 256 --temp 0.1
```

`-np 4` keeps the instructions of four assistants in memory, so each one answers without reading them again.

Then open "AI model settings" on the page, type any word as the API key, and under "Advanced settings" enter the model `gemma4:e2b-it-qat` and the provider URL `http://127.0.0.1:11501/v1`. Select "Save and start".

## Two real buildings on one computer

Download two websites from the [form](https://same-pipe.vercel.app/add/), unpack them, and start each on its own port. `LOCAL=1` lets them read each other on this computer. Without it a site only reads neighbours at public `https` addresses, or the ones its own building wrote down in the form.

```
PORT=8301 LOCAL=1 node server.mjs
PORT=8302 LOCAL=1 node server.mjs
```

Then add each one's address on the other's page, under "Is a building missing?". Report bad water on one of them, and the question comes up on the other. The README in the .zip says how to put one online.

## Put it online

Change `hosts.json` to addresses you own and run `npm run deploy`, which gives each site its own Vercel project. For the free model, put `GEMINI_KEY` into the settings of the city's project, as a secret, and `GROQ_KEY` for the second reader of the books. Read Google's terms for the free tier first: what visitors type may be read by people there, and visitors in some countries may not use it. The function refuses those countries.

## Where things are

- `src/core/` the calculations: pipes and arrival times, which piece leaks (`isolate.js`), who is asked and what follows (`ask.js`, `steps.js`), pressure and ways round (`pressure.js`, `backup.js`), sharing water, the whole loop (`rescue.js`), the department's day (`works.js`), chlorine strip, messages
- `src/city/` the model city, and what the tests measured on it
- `src/site/` the pages: the city (`front.*`, `city/`), the water department (`works.*`, `desk.js`), a building (`index.html`, `app.js`), the five days (`case.*`), the agent networks (`network.mjs`)
- `src/site/town/` the live town of eight buildings: 3D, and a light drawing for computers without a graphics card
- `src/town/` the invented town, what each building publishes, and the department's log
- `src/live/` the small server of a real building's website and of the live try-outs: counting, asking the others, notifications. Also the free model for visitors (`model.mjs`) and the reader of a building's own book (`reader.mjs`)
- `tests/books.json` 80 invented logbooks with the right answers, and `books-read.json` how they were read
- `scripts/` build, serve, deploy, make the city, test it
- `vendor/agentic-web/` the kit, unchanged (Apache 2.0)
