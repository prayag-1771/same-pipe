YOUR BUILDING'S OWN WATER PAGE

What it does
  Every home can say how its tap looks, with one press. The page counts the
  answers, says whether to drink the water, tells when the water comes, and
  writes the warning and the letter to the water department. If neighbouring
  buildings have a page like this, the pages ask each other and find where
  dirty water enters the pipe.

Start it
  1. Install Node 22 or newer from https://nodejs.org
  2. Open a terminal in this folder and run:   node server.mjs
  3. Open http://localhost:8080 in a browser.

  The terminal also shows the link for your homes. It has a key in it, and only
  people who opened that link can answer. Share it in your building's group.

Put it online
  It runs on any computer or host that has Node 22 and keeps its files, for
  example a small computer in the society office. It needs an address that
  others can reach, best with https. PORT and DATA change the port and the
  folder for the answers:   PORT=3000 DATA=/srv/water node server.mjs
  Free hosts that delete files when they sleep would forget the answers.

Neighbours
  On your page, under "Is a building missing?", invite a neighbour or add the
  address of one that has a page already. Ask it to add yours as well.

Good to know
  - building.json holds your building's name, homes, water time and key. Change
    it with a text editor and start again. Do not publish it.
  - data/answers.json holds the answers of the last 14 days. It has no names,
    flats or phone numbers.
  - The page points to where to look. Only a lab test can say water is safe.
  - The code is open: https://github.com/prayag-1771/same-pipe
