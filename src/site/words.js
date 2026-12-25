// The page's fixed words. English is in index.html as well, so the page reads without scripts.
export const WORDS = {
  en: {
    skip: "Skip to today's water", navToday: "Today", navPipe: "Pipe map", navAsk: "Ask", navPapers: "Letter", allEight: "All eight buildings",
    replay: "Replay.", replayNote: "Motipura is an invented town.", replayOrder: "The order of events follows Indore, December 2025.", play: "Play the five days", pause: "Pause", day: "Day", today: "today",
    strong: "Do not drink from the tap", careful: "Boil your water today", none: "No problem on our pipe", tank: "It looks like our own tank", closed: "Clean again, say our homes",
    caseOpen: "Case open.", caseReopened: "Case reopened by residents.", caseAsking: "Waiting for residents to check their taps.", caseClosed: "Case closed by residents.", claimed: (t) => `Department says: “${t}”`,
    why: "Ask the neighbours' assistants why",

    tapTitle: "How is your tap today?", pick: "Press the glass that looks like yours. It is counted at once.", gClear: "Clear", gYellow: "Yellow", gBrown: "Brown", gSmell: "Clear but smells",
    orSay: "Or say it in your own words, in Hindi or English", mic: "Speak", tell: "Tell the building", undo: "Remove my answer",
    tapFine: "No name, flat or phone number is asked. In this replay your answer stays in your browser.",
    counted: ({ water, colour, smell }) => `Counted: ${water === "clean" ? "clear" : [colour, smell && "smells"].filter(Boolean).join(", ") || "dirty"}. Press another glass to change it.`,
    unread: "I could not tell from that. Please press a glass.", needOne: "Press a glass, or write a few words first.", listening: "Listening…", micFailed: "I could not hear that. Please type it or press a glass.",

    homesCount: (n) => `What our ${n} homes say`, homesSay: { dirty: "dirty", clean: "clean", quiet: "have not said" }, askHomes: "Ask the homes that have not said",
    askText: (name, link) => `${name}: how is your tap water today? Please tell us with one press here: ${link}`,

    homesTitle: "Message for our homes", send: "Send to every home", whatsapp: "Share on WhatsApp", listen: "Listen", sendSure: (n) => `Send this to ${n} homes? It cannot be taken back.`, yesSend: "Yes, send it", noSend: "Do not send",
    sent: (n) => `Sent. In this replay it went to ${n} invented homes.`, nothingToSend: "There is nothing to warn about today.",

    pipeTitle: "Where does the dirt get in?", asking: "Asking the neighbours…", nowhere: "Nothing joins up. Fewer than three homes say their water is dirty.",
    enters: (at, sure) => `Just before ${at}. ${sure}% sure.`, inTank: (at, sure) => `Inside ${at}'s own tank, not in the street pipe. ${sure}% sure.`, roadsTitle: "Two pipes could be the one. Open the likelier one first.", roadFrom: (from, to) => `Pipe from ${from} to ${to}`,
    lookWhole: "Whole town", lookLeak: "Where it gets in", bigger: "Make it bigger", smaller: "Back to the page", clock: "Morning water", follow: "Follow the water", openSite: "Open its website",
    table: "What each building's website said", askedAll: (n) => `${n} other buildings' websites answered.`, silent: (n) => `${n} did not answer.`,
    thTime: "Water arrives", thBuilding: "Building", thHomes: "Homes say", thChance: "Chance it is dirty", ours: "this building", noChance: "not known", rare: "under 1%",
    homesSaid: (d, c) => (d + c ? [d && `${d} dirty`, c && `${c} clean`].filter(Boolean).join(", ") : "nothing yet"),
    how: "How can it know the pipe?",
    howText: "Water reaches buildings nearer the tank first. Each building's site shares the minute its water arrives, so the order hints at who feeds whom. The site tries 240 possible pipe maps and trusts the ones that explain the answers best. It can be wrong, so it shows how sure it is, and someone still has to test the water.",
    arrivesAt: (t) => `Water arrives ${t}`, here: "you are here", leakMark: (p) => `Dirt gets in here${p ? `, ${p}%` : ""}`, maybeMark: (p) => `or here, ${p}%`, circleMark: "The usual 250 m circle",

    askTitle: (name) => `Ask ${name}`, askIntro: "It counts your tap, asks the neighbouring buildings' assistants what happened near them, and writes the warning or the letter. हिन्दी में भी पूछ सकते हैं।",
    keyNote: "Everything else on this page works without a key.",
    asks: (a, b) => `${a}'s assistant asks ${b}'s`, answered: (b) => `${b}'s assistant answered`, failedToAsk: (b) => `${b}'s assistant did not answer`, ask1: "Where does the dirt get in?", ask2: "What do the neighbours say happened there?", ask3: "Write the letter to the department",

    letterTitle: "Letter to the water department", letterHow: "Print it or copy it. This page does not send it.", letterMore: "Show the whole letter", letterLess: "Show less", copy: "Copy the letter", print: "Print letter and record", copied: "Copied.", notCopied: "Your browser did not allow copying. Select the text instead.", noLetter: "No letter is needed today.",
    recordTitle: "Our record, day by day", recordHow: "A repair notice does not close the case. It closes when our homes say the water is clean.", thDay: "Day", thCase: "Case", cases: { none: "no case", open: "open", asking: "waiting for homes", reopened: "reopened", closed: "closed" }, warned: (n) => `Warning sent to ${n} homes`,
    nearTitle: "Did something happen near us?", nearWhy: "Digging, a broken drain, a tank cleaning. The neighbours' assistants ask for this, because it can show which pipe to open.", nearLabel: "What happened today", nearDrain: "A drain broke or overflowed", nearDug: "The road was dug up", nearOther: "Something else", nearWhere: "Where, in a few words", nearHint: "Road dug up outside the gate", nearAdd: "Add", nearNone: "Nothing noted so far.", nearRemove: "Remove",
    nearAdded: "Added. In this replay it stays in your browser.", nearShort: "Write a few words about what happened.", nearPrivate: "Please leave out phone numbers.", nearFull: "Five notes a day is the most.",

    foot1: "This page points to where to look. It does not test water. Only a lab test can say water is safe.",
    foot2: "Every building, home and answer here is invented. Same Pipe is an independent project and is not run by any water department.", code: "Code and how it works",
  },
  hi: {
    skip: "आज के पानी पर जाएँ", navToday: "आज", navPipe: "पाइप का नक्शा", navAsk: "पूछें", navPapers: "पत्र", allEight: "आठों इमारतें",
    replay: "रीप्ले।", replayNote: "मोतीपुरा एक काल्पनिक शहर है।", replayOrder: "घटनाओं का क्रम इंदौर, दिसंबर 2025 जैसा है।", play: "पाँचों दिन चलाएँ", pause: "रोकें", day: "दिन", today: "आज",
    strong: "नल का पानी न पिएँ", careful: "आज पानी उबालकर पिएँ", none: "हमारी पाइप में दिक्कत नहीं", tank: "लगता है हमारी अपनी टंकी है", closed: "घरों ने कहा, पानी फिर साफ़ है",
    caseOpen: "केस खुला है।", caseReopened: "निवासियों ने केस दोबारा खोला।", caseAsking: "निवासियों के नल देखने का इंतज़ार है।", caseClosed: "निवासियों ने केस बंद किया।", claimed: (t) => `विभाग का कहना है: “${t}”`,
    why: "पड़ोसियों के सहायकों से पूछें, क्यों",

    tapTitle: "आज आपका नल कैसा है?", pick: "जो गिलास आपके जैसा हो, उसे दबाएँ। जवाब तुरंत गिना जाता है।", gClear: "साफ़", gYellow: "पीला", gBrown: "भूरा", gSmell: "साफ़ पर बदबूदार",
    orSay: "या अपने शब्दों में बताएँ, हिन्दी या अंग्रेज़ी में", mic: "बोलें", tell: "इमारत को बताएँ", undo: "मेरा जवाब हटाएँ",
    tapFine: "नाम, फ़्लैट या फ़ोन नंबर नहीं पूछा जाता। इस रीप्ले में आपका जवाब आपके ब्राउज़र में ही रहता है।",
    counted: ({ water, colour, smell }) => `गिन लिया: ${water === "clean" ? "साफ़" : [{ yellow: "पीला", brown: "भूरा", black: "काला" }[colour], smell && "बदबूदार"].filter(Boolean).join(", ") || "गंदा"}। बदलने के लिए दूसरा गिलास दबाएँ।`,
    unread: "इससे समझ नहीं आया। कृपया एक गिलास दबाएँ।", needOne: "एक गिलास दबाएँ, या पहले कुछ लिखें।", listening: "सुन रहे हैं…", micFailed: "सुनाई नहीं दिया। लिखें या गिलास दबाएँ।",

    homesCount: (n) => `हमारे ${n} घर क्या कहते हैं`, homesSay: { dirty: "गंदा", clean: "साफ़", quiet: "ने नहीं बताया" }, askHomes: "जिन घरों ने नहीं बताया, उनसे पूछें",
    askText: (name, link) => `${name}: आज आपके नल का पानी कैसा है? यहाँ एक बटन दबाकर बताएँ: ${link}`,

    homesTitle: "हमारे घरों के लिए संदेश", send: "हर घर को भेजें", whatsapp: "WhatsApp पर भेजें", listen: "सुनें", sendSure: (n) => `यह संदेश ${n} घरों को भेजें? इसे वापस नहीं लिया जा सकता।`, yesSend: "हाँ, भेजें", noSend: "न भेजें",
    sent: (n) => `भेज दिया। इस रीप्ले में यह ${n} काल्पनिक घरों को गया।`, nothingToSend: "आज चेतावनी देने की ज़रूरत नहीं है।",

    pipeTitle: "गंदगी कहाँ मिल रही है?", asking: "पड़ोसियों से पूछ रहे हैं…", nowhere: "कोई मेल नहीं दिखा। तीन से कम घरों ने पानी गंदा बताया है।",
    enters: (at, sure) => `${at} से ठीक पहले। ${sure}% पक्का।`, inTank: (at, sure) => `${at} की अपनी टंकी में, सड़क की पाइप में नहीं। ${sure}% पक्का।`, roadsTitle: "दो पाइपों में से कोई एक हो सकती है। पहले ज़्यादा संभावना वाली खोलें।", roadFrom: (from, to) => `${from} से ${to} की पाइप`,
    lookWhole: "पूरा शहर", lookLeak: "जहाँ गंदगी मिलती है", bigger: "बड़ा करें", smaller: "पेज पर लौटें", clock: "सुबह का पानी", follow: "पानी के साथ चलें", openSite: "इसकी वेबसाइट खोलें",
    table: "हर इमारत की वेबसाइट ने क्या बताया", askedAll: (n) => `${n} और इमारतों की वेबसाइटों ने जवाब दिया।`, silent: (n) => `${n} ने जवाब नहीं दिया।`,
    thTime: "पानी का समय", thBuilding: "इमारत", thHomes: "घर बताते हैं", thChance: "गंदे होने की संभावना", ours: "यह इमारत", noChance: "पता नहीं", rare: "1% से कम",
    homesSaid: (d, c) => (d + c ? [d && `${d} गंदा`, c && `${c} साफ़`].filter(Boolean).join(", ") : "अभी कुछ नहीं"),
    how: "इसे पाइप का पता कैसे चलता है?",
    howText: "टंकी के पास की इमारतों में पानी पहले आता है। हर इमारत की साइट अपने पानी का समय बताती है, जिससे अंदाज़ा होता है कि पानी किससे होकर किस तक जाता है। साइट 240 संभावित नक्शे जाँचती है और जो जवाबों से सबसे ज़्यादा मेल खाएँ उन पर भरोसा करती है। यह ग़लत भी हो सकती है, इसलिए यह बताती है कि कितनी पक्की है। पानी की जाँच फिर भी ज़रूरी है।",
    arrivesAt: (t) => `पानी का समय ${t}`, here: "आप यहाँ हैं", leakMark: (p) => `गंदगी यहाँ मिलती है${p ? `, ${p}%` : ""}`, maybeMark: (p) => `या यहाँ, ${p}%`, circleMark: "आम 250 मीटर का घेरा",

    askTitle: (name) => `${name} से पूछें`, askIntro: "यह आपके नल का जवाब गिनता है, पड़ोसी इमारतों के सहायकों से पूछता है कि उनके पास क्या हुआ, और चेतावनी या पत्र लिखता है।",
    keyNote: "बाकी पूरा पेज key के बिना चलता है।",
    asks: (a, b) => `${a} का सहायक ${b} के सहायक से पूछ रहा है`, answered: (b) => `${b} के सहायक ने जवाब दिया`, failedToAsk: (b) => `${b} के सहायक ने जवाब नहीं दिया`, ask1: "गंदगी कहाँ मिल रही है?", ask2: "पड़ोसी क्या कहते हैं, वहाँ क्या हुआ था?", ask3: "विभाग को पत्र लिखें",

    letterTitle: "जल विभाग को पत्र", letterHow: "इसे प्रिंट या कॉपी करें। यह पेज इसे ख़ुद नहीं भेजता।", letterMore: "पूरा पत्र दिखाएँ", letterLess: "कम दिखाएँ", copy: "पत्र कॉपी करें", print: "पत्र और रिकॉर्ड प्रिंट करें", copied: "कॉपी हो गया।", notCopied: "ब्राउज़र ने कॉपी नहीं करने दिया। टेक्स्ट चुनकर कॉपी करें।", noLetter: "आज पत्र की ज़रूरत नहीं है।",
    recordTitle: "हमारा रिकॉर्ड, दिन-ब-दिन", recordHow: "मरम्मत की सूचना से केस बंद नहीं होता। वह तब बंद होता है जब हमारे घर पानी साफ़ बताएँ।", thDay: "दिन", thCase: "केस", cases: { none: "कोई केस नहीं", open: "खुला", asking: "घरों का इंतज़ार", reopened: "दोबारा खुला", closed: "बंद" }, warned: (n) => `${n} घरों को चेतावनी भेजी गई`,
    nearTitle: "क्या हमारे पास कुछ हुआ?", nearWhy: "खुदाई, टूटी नाली, टंकी की सफ़ाई। पड़ोसियों के सहायक यही पूछते हैं, क्योंकि इससे पता चल सकता है कि कौन सी पाइप खोलनी है।", nearLabel: "आज क्या हुआ", nearDrain: "नाली टूटी या भर गई", nearDug: "सड़क खोदी गई", nearOther: "कुछ और", nearWhere: "कहाँ, कुछ शब्दों में", nearHint: "गेट के बाहर सड़क खोदी गई", nearAdd: "जोड़ें", nearNone: "अभी कुछ नहीं लिखा गया।", nearRemove: "हटाएँ",
    nearAdded: "जोड़ दिया। इस रीप्ले में यह आपके ब्राउज़र में ही रहता है।", nearShort: "क्या हुआ, कुछ शब्दों में लिखें।", nearPrivate: "कृपया फ़ोन नंबर न लिखें।", nearFull: "एक दिन में ज़्यादा से ज़्यादा पाँच बातें लिखी जा सकती हैं।",

    foot1: "यह पेज बताता है कि कहाँ देखना है। यह पानी की जाँच नहीं करता। पानी सुरक्षित है या नहीं, यह लैब ही बता सकती है।",
    foot2: "यहाँ हर इमारत, घर और जवाब काल्पनिक है। Same Pipe एक स्वतंत्र प्रोजेक्ट है, किसी जल विभाग का नहीं।", code: "कोड और तरीका",
  },
};
