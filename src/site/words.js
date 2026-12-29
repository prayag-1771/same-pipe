// The page's fixed words. English is in index.html as well, so the page reads without scripts.
export const WORDS = {
  en: {
    skip: "Skip to today's water", navToday: "Today", navPipe: "Pipe map", navAsk: "Ask", navPapers: "Letter", allEight: "All eight buildings",
    replay: "Replay.", replayNote: "Motipura is an invented town.", replayOrder: "The order of events follows Indore, December 2025.", play: "Play the five days", pause: "Pause", day: "Day", today: "today",
    strong: "Do not drink from the tap", careful: "Boil your water today", look: "Look at your water first", none: "No problem on our pipe", tank: "It looks like our own tank", closed: "Clean again, say our homes",
    caseOpen: "Case open.", caseReopened: "Case reopened by residents.", caseAsking: "Waiting for residents to check their taps.", caseClosed: "Case closed by residents.", claimed: (t) => `Department says: “${t}”`,
    why: "Ask the neighbours' assistants why",

    tapTitle: "How is your tap today?", pick: "Press the glass that looks like your water. It is counted at once.", gClear: "Clear", gYellow: "Yellow", gBrown: "Brown", gSmell: "Clear but smells",
    orSay: "Or say it in your own words, in Hindi or English", orTell: "Or tell our assistant in your own words, in Hindi or English", mic: "Speak", tell: "Tell the building", undo: "Remove my answer", ill: "Someone at home has loose motions, vomiting or fever",
    tapFine: "No name, flat or phone number is asked. In this replay your answer stays in your browser.",
    counted: ({ water, colour, smell }) => `Counted: ${water === "clean" ? "clear" : [colour, smell && "smells"].filter(Boolean).join(", ") || "dirty"}. Press another glass to change it.`,
    unread: "I could not tell from that. Please press a glass.", needOne: "Press a glass, or write a few words first.", listening: "Listening…", micFailed: "I could not hear that. Please type it or press a glass.",

    valveClose: (t) => `Close our tank valve before ${t}`, valveWhy: (at, m) => `Dirty water reaches us ${m} minutes after ${at}. A closed valve keeps it out of our tank.`, valveStreet: "Dirty water comes in the street pipe. A closed valve keeps it out of our tank.", valveFirst: "Dirty water gets into the pipe just before us. A closed valve keeps it out of our tank.", valveDone: "The valve is closed",
    valveShut: "Our tank valve is closed", valveShutWhy: (t) => `The dirty water that comes at ${t} stops at the valve. The tank keeps the water it has.`, valveUndo: "It is not closed",
    valveOpen: "We can open the tank valve again", valveOpenWhy: "Our homes say the water is clean. Let the street tap run for a while first.", valveOpened: "The valve is open",
    valveWash: (t) => `Keep our tank valve closed until ${t}`, valveWashWhy: (at, m) => `The new water comes at about ${at}. For the first ${m} minutes it only washes the pipes. Open the valve when the street tap runs clear.`, valveWaits: (t) => `Keep it closed until ${t}. Until then the new water only washes the pipes.`,
    valveDry: "Keep our tank valve closed", valveDryWhy: "No water comes for now. Have the tank emptied and washed in the meantime.",
    tellCaretaker: "Tell the caretaker", caretakerTitle: "Message for the caretaker", reachesIn: (m) => `Dirty water reaches us in ${m} min`, reachesNow: "Dirty water runs into our tank", reachesShut: "Dirty water stopped at our valve", newIn: (m) => `The new water reaches us in ${m} min`, newWashes: "The new water washes the pipes first", newNone: "No water comes to us",

    worksFrom: "From the water department", worksFine: "Valves, pipes and crews are simulated in this replay.", homesOf: (n, name) => `${n} homes of ${name}`, away: (m, n) => `${m} m away, for ${n} homes`, tankerFor: (n) => `A tanker, for ${n} homes`,
    news: {
      look: () => ["Please look at the street tap", "The water department asks for it. If the water is dirty there, before our tank, the street pipe leaks. If it is clean, the dirt is in our own tank."],
      drink: ({ from, tanker }) => (from.length ? ["Get drinking water here", "Until our homes say that the tap is clean. The homes there say theirs is."] : ["A tanker brings drinking water", `For ${tanker} homes, until our homes say that the tap is clean.`]),
      dry: ({ from, to, turned, second, mended }) => ["No water comes for now", `${second ? `${from} has clean water now and ${to} does not, so the pipe between them leaks as well. The water department closed it` : `The water department closed the leaking pipe from ${from} to ${to}`} at ${turned}. No other pipe reaches us. ${mended ? "Crews replace it today." : "Water comes again when it is replaced."}`],
      wait: ({ from, to, turned, sure, by }) => ["The leaking pipe is closed", `The water department closed the pipe from ${from} to ${to} at ${turned}, ${sure}% sure. With one click it starts the backup supply, and new water comes round by ${by}.`],
      round: ({ from, to, turned, sure, by, at, fresh, mended }) => (fresh ? [at ? `New water comes round by ${by}` : "The leaking pipe is closed", `The water department closed the pipe from ${from} to ${to} at ${turned}, ${sure}% sure. ${at ? `The new water is here at about ${at}.` : `Our water comes round by ${by} now.`}`] : [`Our water comes round by ${by}`, `The pipe from ${from} to ${to} is closed. ${mended ? "Crews replace it today, and tomorrow the water comes the usual way." : "It stays closed until it is replaced."}`]),
      repaired: ({ pipes }) => [pipes > 1 ? "Both leaking pipes are replaced" : "The leaking pipe is replaced", "Water comes the usual way again. Look at your tap and tell us how it is."],
      wash: () => ["No pipe has to be closed", "The street tap is clean, so the dirt is in our own tank. Have it emptied and washed, and close its lid."],
      give: ({ list }) => ["Neighbours fetch drinking water from us", `${list}. Please let them fill their cans.`],
      through: ({ names, n }) => [`Our street brings water to ${n} more buildings`, `${names}. Their own pipe is closed. Our water stays as it is.`],
      dig: ({ tests, dug, metres }) => ["The pipe outside is replaced today", `${tests} tests showed where it leaks. Crews dig up ${dug} m of it, not all ${metres} m.`],
    },
    lookDirty: "Dirty there", lookClean: "Clean there", lookCounted: { dirty: "Counted: the street tap is dirty.", clean: "Counted: the street tap is clean." }, roadsWorks: (from) => `The water department has the pipe map. It closed the one from ${from}.`,

    waterCome: "Water has come", waterUndo: "It has not come", waterAt: "It came at", waterTell: "Tell the next buildings", waterFine: "In this replay your press stays in your browser.",
    water: { here: (t) => `The water came at ${t} today`, coming: (t) => `Water is on its way, here at about ${t}`, after: () => "The water should be here already", waiting: (t) => `Water usually comes at ${t}` },
    waterCameTo: (at, t) => `It came to ${at} at ${t}.`, waterAllLate: (m) => `That is ${Math.abs(m)} ${Math.abs(m) === 1 ? "minute" : "minutes"} ${m > 0 ? "later" : "earlier"} than usual.`, waterLate: (m) => (m ? `${Math.abs(m)} ${Math.abs(m) === 1 ? "minute" : "minutes"} ${m > 0 ? "later" : "earlier"} than usual.` : "Right on time."), waterOdd: (t) => `Not at its usual time, ${t}.`, waterRound: (by, m) => `It comes round by ${by}, ${m} minutes later than usual.`, waterStops: "It was dirty. No more comes until the pipe is replaced.", waterDirty: "This water is dirty. Close the tank valve if it is still open.",
    waterFirst: "Nobody on the pipe has pressed today. If you see it first, press the button, and the buildings after us know it is on its way.", waterThere: (at, t) => `${at} ${t}`, waterNext: (list) => `On its way to: ${list}.`, cameToday: (t) => `It came at ${t} on this day.`,
    waterShare: (name, t, list) => `${name}: the water came here at ${t}. Expect it at about: ${list}.`, waterShareDirty: "Homes on this pipe say the water is dirty. Close your tank's valve before it comes.", waterShareWash: (m) => `It washes the pipes first. Keep your tank's valve closed for the first ${m} minutes.`,


    stripWhy: "Looks clear, but is it? A chlorine strip can show more.", stripOpen: "Check a strip by photo", stripCounted: { none: "Counted: almost no chlorine in our water.", ok: "Counted: chlorine is there." }, stripTitle: "Check the chlorine with a photo",
    stripHow: "A little chlorine keeps pipe water safe. Sewage uses it up, often before the water looks dirty. Dip a chlorine strip in water from the street tap, lay it beside the colour chart on its box, and take one photo of both.",
    stripTake: "Take or choose a photo", stripSample: "Try a made-up photo", stripAgain: "Press the spots again", stripCount: "Count it for our building", stripFailed: "This file could not be opened as a photo.", stripMadeUp: "A made-up photo in yellow light. The three spots are already pressed.",
    stripPress: { pad: "Press the wet pad of the strip.", zero: "Press the chart's square for 0.", some: "Press the chart's square for 0.5." },
    stripSays: { none: ["Almost no chlorine", "Clear water can still carry sewage. Boil it before drinking, and tell your building."], ok: ["Chlorine is there", "That is a good sign, but it does not prove the water is safe."], unsure: ["Too close to call", "Take another photo in daylight, with no shade on the strip."], retake: ["This cannot be read", "Press the pad and the two squares again, or take a sharper photo in daylight."] },
    stripFine: "The photo stays on your device. A strip shows chlorine, not germs, and this reading has only been tried on made-up photos so far. Only a lab can say water is safe.",
    chlorineSaid: { none: "Test strip: almost no chlorine", ok: "Test strip: chlorine is there" }, askedAgain: "This page asks them again every five minutes.",

    homesCount: (n) => `What our ${n} homes say`, homesSay: { dirty: "dirty", clean: "clean", quiet: "have not said" }, askHomes: "Ask the homes that have not said",
    askText: (name, link) => `${name}: how is your tap water today? Please tell us with one press here: ${link}`,

    homesTitle: "Message for our homes", send: "Send to every home", whatsapp: "Share on WhatsApp", listen: "Listen", sendSure: (n) => `Send this to ${n} homes? It cannot be taken back.`, yesSend: "Yes, send it", noSend: "Do not send",
    sent: (n) => `Sent. In this replay it went to ${n} invented homes.`, nothingToSend: "There is nothing to warn about today.",

    pipeTitle: "Where does the contamination enter?", asking: "Asking the neighbours…",
    entersBack: (at, sure) => `In the street pipe, somewhere before ${at}. ${sure}% sure.`, enters: (at, sure) => `Just before ${at}. ${sure}% sure.`, inTank: (at, sure) => `Inside ${at}'s own tank, not in the street pipe. ${sure}% sure.`, roadsTwo: "Two pipes fit the answers. The numbers cannot settle it. The neighbours beside them may know what happened there.", roadsAsked: (names) => `${names} told what happened near them. That counts as evidence.`, roadFrom: (from, to) => `${from} to ${to}`, before: (p) => `${p}% before asking`, and: " and ",
    lookWhole: "Whole town", lookLeak: "Where it enters", bigger: "Full screen", smaller: "Back to the page", clock: "Morning supply", follow: "Follow the water", openSite: "Open its website",
    table: "What each building's website reports", askedAll: (n) => (n === 1 ? "One other building's website answered." : `${n} other buildings' websites answered.`), silent: (n) => `${n} did not answer.`,
    thTime: "Water arrives", thBuilding: "Building", thHomes: "Homes say", thChance: "Chance it is dirty", ours: "this building", noChance: "not known", rare: "under 1%",
    homesSaid: (d, c) => (d + c ? [d && `${d} dirty`, c && `${c} clean`].filter(Boolean).join(", ") : "nothing yet"),
    how: "How the pipe is worked out", lgWindow: "Each window is one home:", lgClean: "clean", lgDirty: "dirty", lgQuiet: "no answer", lgStrong: "told not to drink", lgCareful: "told to boil",
    howText: "Water reaches buildings nearer the tank first. Each building's site shares the minute its water arrives, so the order hints at who feeds whom. Every press of “Water has come” makes these times better. The site tries 240 possible pipe maps and trusts the ones that explain the answers best. It can be wrong, so it shows how sure it is, and someone still has to test the water.",
    arrivesAt: (t) => `Water arrives ${t}`, here: "you are here", leakMark: (p) => `Enters here${p ? `, ${p}%` : ""}`, maybeMark: (p) => `or here, ${p}%`, circleMark: "250 m radius", tankMark: "Overhead tank", shutMark: "valve closed", cutMark: "Leaking pipe, closed", roundMark: "Water comes this way",

    askTitle: (name) => `Ask ${name}`, askIntro: "It counts your tap, asks the neighbouring buildings' assistants what happened near them, and writes the warning or the letter. हिन्दी में भी पूछ सकते हैं।",
    keyNote: "Works without a key, on a free model with a daily limit. Please type nothing private here.", runLink: "See a recorded talk of two assistants",
    asks: (a, b) => `${a}'s assistant asks ${b}'s`, answered: (b) => `${b}'s assistant answered`, failedToAsk: (b) => `${b}'s assistant did not answer`, ask1: "Where does the contamination enter?", ask2: "What do the neighbours say happened there?", ask3: "Write the letter to the department",

    onlyUs: "Not known yet. No other building has answered, so it can be the street pipe or our own tank.", noNeighbours: "No neighbour has a page yet.",
    joinTitle: (name) => `${name} wants to join our pipe`, joinWhy: (homes, t) => `It has ${homes} ${homes === 1 ? "home" : "homes"}, and its water comes at ${t}. In this replay it is added in your browser only.`, joinWhyLive: (address) => `Its page is ${address}. Add it only if you know the building. Its answers then count in ours.`, joinAdd: "Add it to our pipe", joinNot: "Not now", joinDone: "Added. Its answers count from now on.", joinFailed: "No building's page answered at that address.",
    inviteTitle: "Is a building missing?", inviteWhy: "Every building on the pipe makes the answer surer. A new one gets its own page in a minute.", inviteLink: "Add a building",

    noAssistant: "A page made from a link has no assistant. The website you can download for a real building has one, and it can ask the neighbours' assistants.", getWebsite: "Get the website for a real building",
    letterTitle: "Letter to the water department", letterHow: "Print it or copy it. This page does not send it.", letterMore: "Show the whole letter", letterLess: "Show less", copy: "Copy the letter", print: "Print letter and record", copied: "Copied.", notCopied: "Your browser did not allow copying. Select the text instead.", noLetter: "No letter is needed today.",
    recordTitle: "Our record, day by day", recordHow: "A repair notice does not close the case. It closes when our homes say the water is clean.", thDay: "Day", thCase: "Case", cases: { none: "no case", open: "open", asking: "waiting for homes", reopened: "reopened", closed: "closed" }, warned: (n) => `Warning sent to ${n} homes`,
    nearTitle: "Did something happen near us?", nearWhy: "Digging, a broken drain, a tank cleaning. The neighbours' assistants ask for this, because it can show which pipe leaks.", nearBook: "This is the guard's book. It stays on our own server: another building's assistant hears only of a broken drain or digging in the street, on whose side, and on which day. You can read it here because the town is invented.", nearLabel: "What happened today", nearDrain: "A drain broke or overflowed", nearDug: "The road was dug up", nearOther: "Something else", nearWhere: "Where, in a few words", nearHint: "Road dug up outside the gate", nearAdd: "Add", nearNone: "Nothing noted so far.", nearRemove: "Remove",
    nearAdded: "Added. In this replay it stays in your browser.", nearShort: "Write a few words about what happened.", nearPrivate: "Please leave out phone numbers.", nearFull: "Five notes a day is the most.",

    foot1: "This page points to where to look. It does not test water. Only a lab test can say water is safe.",
    foot2: "Every building, home and answer here is invented. Same Pipe is an independent project and is not run by any water department.", code: "Code and how it works",
  },
  hi: {
    skip: "आज के पानी पर जाएँ", navToday: "आज", navPipe: "पाइप का नक्शा", navAsk: "पूछें", navPapers: "पत्र", allEight: "आठों इमारतें",
    replay: "रीप्ले।", replayNote: "मोतीपुरा एक काल्पनिक शहर है।", replayOrder: "घटनाओं का क्रम इंदौर, दिसंबर 2025 जैसा है।", play: "पाँचों दिन चलाएँ", pause: "रोकें", day: "दिन", today: "आज",
    strong: "नल का पानी न पिएँ", careful: "आज पानी उबालकर पिएँ", look: "पहले अपना पानी देखें", none: "हमारी पाइप में दिक्कत नहीं", tank: "लगता है हमारी अपनी टंकी है", closed: "घरों ने कहा, पानी फिर साफ़ है",
    caseOpen: "केस खुला है।", caseReopened: "निवासियों ने केस दोबारा खोला।", caseAsking: "निवासियों के नल देखने का इंतज़ार है।", caseClosed: "निवासियों ने केस बंद किया।", claimed: (t) => `विभाग का कहना है: “${t}”`,
    why: "पड़ोसियों के सहायकों से पूछें, क्यों",

    tapTitle: "आज आपका नल कैसा है?", pick: "जो गिलास आपके पानी जैसा हो, उसे दबाएँ। जवाब तुरंत गिना जाता है।", gClear: "साफ़", gYellow: "पीला", gBrown: "भूरा", gSmell: "साफ़ पर बदबूदार",
    orSay: "या अपने शब्दों में बताएँ, हिन्दी या अंग्रेज़ी में", orTell: "या हमारे सहायक को अपने शब्दों में बताएँ, हिन्दी या अंग्रेज़ी में", mic: "बोलें", tell: "इमारत को बताएँ", undo: "मेरा जवाब हटाएँ", ill: "घर में किसी को दस्त, उल्टी या बुखार है",
    tapFine: "नाम, फ़्लैट या फ़ोन नंबर नहीं पूछा जाता। इस रीप्ले में आपका जवाब आपके ब्राउज़र में ही रहता है।",
    counted: ({ water, colour, smell }) => `गिन लिया: ${water === "clean" ? "साफ़" : [{ yellow: "पीला", brown: "भूरा", black: "काला" }[colour], smell && "बदबूदार"].filter(Boolean).join(", ") || "गंदा"}। बदलने के लिए दूसरा गिलास दबाएँ।`,
    unread: "इससे समझ नहीं आया। कृपया एक गिलास दबाएँ।", needOne: "एक गिलास दबाएँ, या पहले कुछ लिखें।", listening: "सुन रहे हैं…", micFailed: "सुनाई नहीं दिया। लिखें या गिलास दबाएँ।",

    valveClose: (t) => `${t} से पहले हमारी टंकी का वाल्व बंद करें`, valveWhy: (at, m) => `गंदा पानी ${at} के ${m} मिनट बाद हम तक पहुँचता है। वाल्व बंद हो तो वह टंकी में नहीं जाता।`, valveStreet: "सड़क की पाइप में गंदा पानी आ रहा है। वाल्व बंद हो तो वह टंकी में नहीं जाता।", valveFirst: "गंदा पानी हमारे ठीक पहले पाइप में मिलता है। वाल्व बंद हो तो वह टंकी में नहीं जाता।", valveDone: "वाल्व बंद है",
    valveShut: "हमारी टंकी का वाल्व बंद है", valveShutWhy: (t) => `${t} बजे आने वाला गंदा पानी वाल्व पर रुक जाएगा। टंकी में पहले वाला पानी ही रहेगा।`, valveUndo: "वाल्व बंद नहीं है",
    valveOpen: "अब टंकी का वाल्व खोल सकते हैं", valveOpenWhy: "हमारे घरों ने पानी साफ़ बताया है। पहले सड़क वाले नल से थोड़ा पानी बहने दें।", valveOpened: "वाल्व खुला है",
    valveWash: (t) => `हमारी टंकी का वाल्व ${t} बजे तक बंद रखें`, valveWashWhy: (at, m) => `नया पानी लगभग ${at} बजे आएगा। पहले ${m} मिनट वह सिर्फ़ पाइपें धोएगा। सड़क वाले नल का पानी साफ़ आए, तब वाल्व खोलें।`, valveWaits: (t) => `इसे ${t} बजे तक बंद रखें। तब तक नया पानी सिर्फ़ पाइपें धोता है।`,
    valveDry: "हमारी टंकी का वाल्व बंद रखें", valveDryWhy: "पानी अभी नहीं आएगा। इस बीच टंकी खाली करके धुलवाएँ।",
    tellCaretaker: "चौकीदार को बताएँ", caretakerTitle: "चौकीदार के लिए संदेश", reachesIn: (m) => `गंदा पानी ${m} मिनट में हम तक पहुँचेगा`, reachesNow: "गंदा पानी हमारी टंकी में जा रहा है", reachesShut: "गंदा पानी हमारे वाल्व पर रुक गया", newIn: (m) => `नया पानी ${m} मिनट में हम तक पहुँचेगा`, newWashes: "नया पानी पहले पाइपें धोता है", newNone: "हम तक पानी नहीं आ रहा",

    worksFrom: "जल विभाग से", worksFine: "इस रीप्ले में वाल्व, पाइपें और मरम्मत सिर्फ़ मॉडल हैं।", homesOf: (n, name) => `${name} के ${n} घर`, away: (m, n) => `${m} मीटर दूर, ${n} घरों के लिए`, tankerFor: (n) => `टैंकर, ${n} घरों के लिए`,
    news: {
      look: () => ["सड़क वाला नल देखें", "जल विभाग पूछ रहा है। टंकी से पहले, सड़क वाले नल का पानी गंदा है, तो सड़क की पाइप टूटी है। वहाँ साफ़ है, तो गंदगी हमारी अपनी टंकी में है।"],
      drink: ({ from, tanker }) => (from.length ? ["पीने का पानी यहाँ से लें", "जब तक हमारे घर नल का पानी साफ़ न बताएँ। वहाँ के घरों ने अपना पानी साफ़ बताया है।"] : ["पीने का पानी टैंकर से आएगा", `${tanker} घरों के लिए, जब तक हमारे घर नल का पानी साफ़ न बताएँ।`]),
      dry: ({ from, to, turned, second, mended }) => ["पानी अभी नहीं आएगा", `${second ? `${from} में पानी अब साफ़ है और ${to} में नहीं, यानी बीच की पाइप भी टूटी है। जल विभाग ने उसे ${turned} बजे बंद कर दिया।` : `जल विभाग ने ${from} से ${to} तक की टूटी पाइप ${turned} बजे बंद कर दी।`} किसी और पाइप से पानी हम तक नहीं आ सकता। ${mended ? "पाइप आज बदली जा रही है।" : "पाइप बदले जाने पर पानी फिर आएगा।"}`],
      wait: ({ from, to, turned, sure, by }) => ["टूटी पाइप बंद कर दी गई", `जल विभाग ने ${from} से ${to} तक की पाइप ${turned} बजे बंद कर दी। भरोसा ${sure}% है। वहाँ एक बटन दबते ही बैकअप पानी शुरू होगा, और नया पानी ${by} की तरफ़ से आएगा।`],
      round: ({ from, to, turned, sure, by, at, fresh, mended }) => (fresh ? [at ? `नया पानी ${by} की तरफ़ से आता है` : "टूटी पाइप बंद कर दी गई", `जल विभाग ने ${from} से ${to} तक की पाइप ${turned} बजे बंद कर दी। भरोसा ${sure}% है। ${at ? `नया पानी लगभग ${at} बजे यहाँ पहुँचेगा।` : `हमारा पानी अब ${by} की तरफ़ से आता है।`}`] : [`हमारा पानी ${by} की तरफ़ से आता है`, `${from} से ${to} तक की पाइप बंद है। ${mended ? "वह आज बदली जा रही है, और कल पानी रोज़ वाले रास्ते से आएगा।" : "बदले जाने तक वह बंद रहेगी।"}`]),
      repaired: ({ pipes }) => [pipes > 1 ? "दोनों टूटी पाइपें बदल दी गईं" : "टूटी पाइप बदल दी गई", "पानी फिर रोज़ वाले रास्ते से आता है। अपना नल देखें और यहाँ बताएँ।"],
      wash: () => ["कोई पाइप बंद करने की ज़रूरत नहीं", "सड़क वाले नल का पानी साफ़ है, यानी गंदगी हमारी अपनी टंकी में है। टंकी खाली करके धुलवाएँ और ढक्कन बंद रखें।"],
      give: ({ list }) => ["पड़ोसी हमसे पीने का पानी लेंगे", `${list}। कृपया उन्हें पानी भरने दें।`],
      through: ({ names, n }) => [`हमारी सड़क की पाइप से ${n} और इमारतों को पानी जाता है`, `${names}। उनकी अपनी पाइप बंद है। हमारा पानी पहले जैसा ही है।`],
      dig: ({ tests, dug, metres }) => ["बाहर की पाइप आज बदली जा रही है", `${tests} जाँचों से पता चला कि वह कहाँ टूटी है। पूरी ${metres} मीटर नहीं, सिर्फ़ ${dug} मीटर खुदेगी।`],
    },
    lookDirty: "वहाँ गंदा है", lookClean: "वहाँ साफ़ है", lookCounted: { dirty: "गिन लिया: सड़क वाले नल का पानी गंदा है।", clean: "गिन लिया: सड़क वाले नल का पानी साफ़ है।" }, roadsWorks: (from) => `जल विभाग के पास पाइपों का नक्शा है। उसने ${from} वाली पाइप बंद की है।`,

    waterCome: "पानी आ गया", waterUndo: "पानी नहीं आया", waterAt: "पानी आया", waterTell: "आगे की इमारतों को बताएँ", waterFine: "इस रीप्ले में यह आपके ब्राउज़र में ही रहता है।",
    water: { here: (t) => `आज पानी ${t} बजे आया`, coming: (t) => `पानी रास्ते में है, यहाँ लगभग ${t} बजे`, after: () => "पानी अब तक आ जाना चाहिए था", waiting: (t) => `पानी अक्सर ${t} बजे आता है` },
    waterCameTo: (at, t) => `${at} में ${t} बजे आ चुका है।`, waterAllLate: (m) => `यह रोज़ से ${Math.abs(m)} मिनट ${m > 0 ? "देर से" : "पहले"} है।`, waterLate: (m) => (m ? `रोज़ से ${Math.abs(m)} मिनट ${m > 0 ? "देर से" : "पहले"}।` : "ठीक समय पर।"), waterOdd: (t) => `यह रोज़ का समय, ${t}, नहीं है।`, waterRound: (by, m) => `यह ${by} की तरफ़ से आता है, रोज़ से ${m} मिनट बाद।`, waterStops: "यह गंदा था। पाइप बदले जाने तक और पानी नहीं आएगा।", waterDirty: "यह पानी गंदा है। टंकी का वाल्व खुला हो तो बंद करें।",
    waterFirst: "आज इस पाइप पर अभी किसी ने नहीं बताया। पानी दिखे तो बटन दबाएँ, ताकि आगे की इमारतों को पता चले कि पानी आ रहा है।", waterThere: (at, t) => `${at} ${t}`, waterNext: (list) => `आगे पहुँचेगा: ${list}।`, cameToday: (t) => `इस दिन ${t} बजे आया।`,
    waterShare: (name, t, list) => `${name}: यहाँ पानी ${t} बजे आ गया। लगभग इस समय पहुँचेगा: ${list}।`, waterShareDirty: "इस पाइप पर घरों ने पानी गंदा बताया है। पानी आने से पहले अपनी टंकी का वाल्व बंद कर दें।", waterShareWash: (m) => `यह पानी पहले पाइपें धोता है। पहले ${m} मिनट अपनी टंकी का वाल्व बंद रखें।`,


    stripWhy: "पानी साफ़ दिखता है, पर क्या है? क्लोरीन स्ट्रिप से और पता चलता है।", stripOpen: "स्ट्रिप की फ़ोटो से जाँचें", stripCounted: { none: "गिन लिया: हमारे पानी में क्लोरीन लगभग नहीं है।", ok: "गिन लिया: क्लोरीन मौजूद है।" }, stripTitle: "फ़ोटो से क्लोरीन जाँचें",
    stripHow: "थोड़ी क्लोरीन पाइप के पानी को सुरक्षित रखती है। गंदगी उसे ख़त्म कर देती है, अक्सर पानी गंदा दिखने से पहले। सड़क वाले नल के पानी में स्ट्रिप डुबोएँ, उसे डिब्बे के रंगों वाले चार्ट के पास रखें और दोनों की एक फ़ोटो लें।",
    stripTake: "फ़ोटो लें या चुनें", stripSample: "बनाई हुई फ़ोटो से देखें", stripAgain: "जगहें फिर से दबाएँ", stripCount: "हमारी इमारत के लिए गिनें", stripFailed: "यह फ़ाइल फ़ोटो की तरह नहीं खुली।", stripMadeUp: "पीली रोशनी में बनाई हुई फ़ोटो। तीनों जगहें पहले से दबी हैं।",
    stripPress: { pad: "स्ट्रिप का गीला हिस्सा दबाएँ।", zero: "चार्ट में 0 वाला खाना दबाएँ।", some: "चार्ट में 0.5 वाला खाना दबाएँ।" },
    stripSays: { none: ["क्लोरीन लगभग नहीं है", "साफ़ दिखने वाले पानी में भी गंदगी हो सकती है। उबालकर पिएँ और अपनी इमारत को बताएँ।"], ok: ["क्लोरीन मौजूद है", "यह अच्छी बात है, पर इससे साबित नहीं होता कि पानी सुरक्षित है।"], unsure: ["साफ़ पता नहीं चल रहा", "दिन की रोशनी में एक और फ़ोटो लें, स्ट्रिप पर छाया न हो।"], retake: ["यह पढ़ा नहीं जा सका", "स्ट्रिप और दोनों खाने फिर से दबाएँ, या दिन की रोशनी में साफ़ फ़ोटो लें।"] },
    stripFine: "फ़ोटो आपके फ़ोन में ही रहती है। स्ट्रिप क्लोरीन दिखाती है, कीटाणु नहीं, और यह तरीका अभी सिर्फ़ बनाई हुई फ़ोटो पर आज़माया गया है। पानी सुरक्षित है या नहीं, यह लैब ही बता सकती है।",
    chlorineSaid: { none: "टेस्ट स्ट्रिप: क्लोरीन लगभग नहीं", ok: "टेस्ट स्ट्रिप: क्लोरीन मौजूद" }, askedAgain: "यह पेज हर पाँच मिनट में उनसे फिर पूछता है।",

    homesCount: (n) => `हमारे ${n} घर क्या कहते हैं`, homesSay: { dirty: "गंदा", clean: "साफ़", quiet: "ने नहीं बताया" }, askHomes: "जिन घरों ने नहीं बताया, उनसे पूछें",
    askText: (name, link) => `${name}: आज आपके नल का पानी कैसा है? यहाँ एक बटन दबाकर बताएँ: ${link}`,

    homesTitle: "हमारे घरों के लिए संदेश", send: "हर घर को भेजें", whatsapp: "WhatsApp पर भेजें", listen: "सुनें", sendSure: (n) => `यह संदेश ${n} घरों को भेजें? इसे वापस नहीं लिया जा सकता।`, yesSend: "हाँ, भेजें", noSend: "न भेजें",
    sent: (n) => `भेज दिया। इस रीप्ले में यह ${n} काल्पनिक घरों को गया।`, nothingToSend: "आज चेतावनी देने की ज़रूरत नहीं है।",

    pipeTitle: "गंदगी कहाँ मिल रही है?", asking: "पड़ोसियों से पूछ रहे हैं…",
    entersBack: (at, sure) => `सड़क की पाइप में, ${at} से पहले कहीं। ${sure}% पक्का।`, enters: (at, sure) => `${at} से ठीक पहले। ${sure}% पक्का।`, inTank: (at, sure) => `${at} की अपनी टंकी में, सड़क की पाइप में नहीं। ${sure}% पक्का।`, roadsTwo: "दो पाइपें जवाबों से मेल खाती हैं। सिर्फ़ गिनती से फ़ैसला नहीं होता। उनके पास के पड़ोसियों को पता हो सकता है कि वहाँ क्या हुआ।", roadsAsked: (names) => `${names} ने बताया कि उनके पास क्या हुआ। यह सबूत में गिना गया।`, roadFrom: (from, to) => `${from} से ${to}`, before: (p) => `पूछने से पहले ${p}%`, and: " और ",
    lookWhole: "पूरा शहर", lookLeak: "जहाँ गंदगी मिलती है", bigger: "पूरी स्क्रीन", smaller: "पेज पर लौटें", clock: "सुबह की सप्लाई", follow: "पानी के साथ चलें", openSite: "इसकी वेबसाइट खोलें",
    table: "हर इमारत की वेबसाइट ने क्या बताया", askedAll: (n) => (n === 1 ? "एक और इमारत की वेबसाइट ने जवाब दिया।" : `${n} और इमारतों की वेबसाइटों ने जवाब दिया।`), silent: (n) => `${n} ने जवाब नहीं दिया।`,
    thTime: "पानी का समय", thBuilding: "इमारत", thHomes: "घर बताते हैं", thChance: "गंदे होने की संभावना", ours: "यह इमारत", noChance: "पता नहीं", rare: "1% से कम",
    homesSaid: (d, c) => (d + c ? [d && `${d} गंदा`, c && `${c} साफ़`].filter(Boolean).join(", ") : "अभी कुछ नहीं"),
    how: "पाइप का पता कैसे लगाया जाता है", lgWindow: "हर खिड़की एक घर है:", lgClean: "साफ़", lgDirty: "गंदा", lgQuiet: "जवाब नहीं", lgStrong: "पीने से मना किया", lgCareful: "उबालने को कहा",
    howText: "टंकी के पास की इमारतों में पानी पहले आता है। हर इमारत की साइट अपने पानी का समय बताती है, जिससे अंदाज़ा होता है कि पानी किससे होकर किस तक जाता है। “पानी आ गया” का हर बटन इस समय को और सही करता है। साइट 240 संभावित नक्शे जाँचती है और जो जवाबों से सबसे ज़्यादा मेल खाएँ उन पर भरोसा करती है। यह ग़लत भी हो सकती है, इसलिए यह बताती है कि कितनी पक्की है। पानी की जाँच फिर भी ज़रूरी है।",
    arrivesAt: (t) => `पानी का समय ${t}`, here: "आप यहाँ हैं", leakMark: (p) => `गंदगी यहाँ मिलती है${p ? `, ${p}%` : ""}`, maybeMark: (p) => `या यहाँ, ${p}%`, circleMark: "250 मीटर का घेरा", tankMark: "पानी की टंकी", shutMark: "वाल्व बंद", cutMark: "टूटी पाइप, बंद", roundMark: "पानी इधर से आता है",

    askTitle: (name) => `${name} से पूछें`, askIntro: "यह आपके नल का जवाब गिनता है, पड़ोसी इमारतों के सहायकों से पूछता है कि उनके पास क्या हुआ, और चेतावनी या पत्र लिखता है।",
    keyNote: "यह key के बिना चलता है, रोज़ की सीमा वाले मुफ़्त मॉडल पर। यहाँ कोई निजी बात न लिखें।", runLink: "दो सहायकों की रिकॉर्ड की हुई बातचीत देखें",
    asks: (a, b) => `${a} का सहायक ${b} के सहायक से पूछ रहा है`, answered: (b) => `${b} के सहायक ने जवाब दिया`, failedToAsk: (b) => `${b} के सहायक ने जवाब नहीं दिया`, ask1: "गंदगी कहाँ मिल रही है?", ask2: "पड़ोसी क्या कहते हैं, वहाँ क्या हुआ था?", ask3: "विभाग को पत्र लिखें",

    onlyUs: "अभी पता नहीं। किसी और इमारत ने जवाब नहीं दिया, इसलिए गंदगी सड़क की पाइप में भी हो सकती है और हमारी टंकी में भी।", noNeighbours: "अभी किसी पड़ोसी का पेज नहीं है।",
    joinTitle: (name) => `${name} हमारी पाइप से जुड़ना चाहती है`, joinWhy: (homes, t) => `वहाँ ${homes} घर हैं और पानी ${t} बजे आता है। इस रीप्ले में यह सिर्फ़ आपके ब्राउज़र में जुड़ती है।`, joinWhyLive: (address) => `इसका पेज ${address} है। इमारत को जानते हों तभी जोड़ें। फिर उसके जवाब हमारे साथ गिने जाएँगे।`, joinAdd: "हमारी पाइप से जोड़ें", joinNot: "अभी नहीं", joinDone: "जोड़ दिया। अब इसके जवाब भी गिने जाएँगे।", joinFailed: "उस पते पर किसी इमारत का पेज नहीं मिला।",
    inviteTitle: "कोई इमारत छूट गई?", inviteWhy: "पाइप की हर इमारत से जवाब और पक्का होता है। नई इमारत का पेज एक मिनट में बन जाता है।", inviteLink: "इमारत जोड़ें",

    noAssistant: "लिंक से बने पेज में सहायक नहीं होता। असली इमारत के लिए जो वेबसाइट डाउनलोड होती है, उसमें सहायक है और वह पड़ोसियों के सहायकों से पूछ सकता है।", getWebsite: "असली इमारत के लिए वेबसाइट लें",
    letterTitle: "जल विभाग को पत्र", letterHow: "इसे प्रिंट या कॉपी करें। यह पेज इसे ख़ुद नहीं भेजता।", letterMore: "पूरा पत्र दिखाएँ", letterLess: "कम दिखाएँ", copy: "पत्र कॉपी करें", print: "पत्र और रिकॉर्ड प्रिंट करें", copied: "कॉपी हो गया।", notCopied: "ब्राउज़र ने कॉपी नहीं करने दिया। टेक्स्ट चुनकर कॉपी करें।", noLetter: "आज पत्र की ज़रूरत नहीं है।",
    recordTitle: "हमारा रिकॉर्ड, दिन-ब-दिन", recordHow: "मरम्मत की सूचना से केस बंद नहीं होता। वह तब बंद होता है जब हमारे घर पानी साफ़ बताएँ।", thDay: "दिन", thCase: "केस", cases: { none: "कोई केस नहीं", open: "खुला", asking: "घरों का इंतज़ार", reopened: "दोबारा खुला", closed: "बंद" }, warned: (n) => `${n} घरों को चेतावनी भेजी गई`,
    nearTitle: "क्या हमारे पास कुछ हुआ?", nearWhy: "खुदाई, टूटी नाली, टंकी की सफ़ाई। पड़ोसियों के सहायक यही पूछते हैं, क्योंकि इससे पता चल सकता है कि कौन सी पाइप खोलनी है।", nearBook: "यह गार्ड का रजिस्टर है। यह हमारे अपने सर्वर पर रहता है: दूसरी इमारत के सहायक को सिर्फ़ इतना पता चलता है कि सड़क पर नाली टूटी या खुदाई हुई, किसकी तरफ़ और किस दिन। यहाँ आप इसे पढ़ सकते हैं, क्योंकि शहर काल्पनिक है।", nearLabel: "आज क्या हुआ", nearDrain: "नाली टूटी या भर गई", nearDug: "सड़क खोदी गई", nearOther: "कुछ और", nearWhere: "कहाँ, कुछ शब्दों में", nearHint: "गेट के बाहर सड़क खोदी गई", nearAdd: "जोड़ें", nearNone: "अभी कुछ नहीं लिखा गया।", nearRemove: "हटाएँ",
    nearAdded: "जोड़ दिया। इस रीप्ले में यह आपके ब्राउज़र में ही रहता है।", nearShort: "क्या हुआ, कुछ शब्दों में लिखें।", nearPrivate: "कृपया फ़ोन नंबर न लिखें।", nearFull: "एक दिन में ज़्यादा से ज़्यादा पाँच बातें लिखी जा सकती हैं।",

    foot1: "यह पेज बताता है कि कहाँ देखना है। यह पानी की जाँच नहीं करता। पानी सुरक्षित है या नहीं, यह लैब ही बता सकती है।",
    foot2: "यहाँ हर इमारत, घर और जवाब काल्पनिक है। Same Pipe एक स्वतंत्र प्रोजेक्ट है, किसी जल विभाग का नहीं।", code: "कोड और तरीका",
  },
};
