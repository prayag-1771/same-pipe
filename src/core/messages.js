// Every message the site writes. Numbers and names come from code, never from a model.
// Health advice follows WHO and CDC basics: a rolling boil for one minute, ORS for loose
// motions, a doctor for blood, high fever, or a very weak child.

const BOIL = {
  en: "Drink only sealed bottled water, or clear water that has boiled for a full minute. Use it for brushing teeth, washing fruit and a baby's milk too.",
  hi: "सिर्फ़ सीलबंद बोतल का पानी पिएँ, या साफ़ दिखने वाला पानी एक मिनट तक खौलाकर। ब्रश करने, फल धोने और बच्चे के दूध में भी वही पानी लें।",
};
export const DOCTOR = {
  en: "Loose motions: start ORS at once. Blood, high fever, or a child too weak to drink: go to a doctor today.",
  hi: "दस्त हो तो तुरंत ORS शुरू करें। खून आए, तेज़ बुखार हो या बच्चा पानी न पी पाए, तो आज ही डॉक्टर के पास जाएँ।",
};

/** For somebody whose own water looks or smells bad, whatever the other homes of the building say. */
export const OWN_TAP = {
  en: { sign: "Do not drink the water from your tap, not even boiled.", advice: "Boiling kills germs, but the dirt stays in. Drink bottled water, or water from a building whose homes say it is clean. Use it for brushing teeth and a baby's milk too." },
  hi: { sign: "अपने नल का पानी न पिएँ, उबालकर भी नहीं।", advice: "उबालने से कीटाणु मरते हैं, पर गंदगी नहीं निकलती। बोतल का पानी पिएँ, या ऐसी इमारत से लें जहाँ घरों ने पानी साफ़ बताया है। ब्रश करने और बच्चे के दूध में भी वही पानी लें।" },
};

/** Where the homes get drinking water while the tap is dirty, from newsFor(), in both languages. */
function drinkFrom(news, nameOf) {
  const { from = [], tanker = 0 } = news.find((n) => n.kind === "drink") ?? {};
  const places = (language, line, and) => from.map((g) => line(nameOf(g.id)[language], g.metres)).join(and);
  return {
    en: [from.length && `Drinking water from neighbours whose homes say it is clean: ${places("en", (name, m) => `${name}, ${m} m away`, "; ")}.`, tanker && `A tanker brings drinking water${from.length ? ` for the other ${tanker} homes` : ""}.`].filter(Boolean).join(" "),
    hi: [from.length && `पीने का पानी उन पड़ोसियों से लें, जहाँ घरों ने पानी साफ़ बताया है: ${places("hi", (name, m) => `${name}, ${m} मीटर दूर`, "; ")}।`, tanker && `${from.length ? `बाकी ${tanker} घरों के लिए ` : ""}टैंकर पीने का पानी लाएगा।`].filter(Boolean).join(" "),
  };
}

/** The message for this building's homes. `why` is from reasonFor(), and `news` from newsFor() where a water
 *  department has closed a pipe. */
export function homesMessage(level, why, language = "en", { news = [], nameOf } = {}) {
  const hi = language === "hi";
  if (level === "strong") {
    return [hi ? "पानी की चेतावनी: नल का पानी सीधे न पिएँ।" : "Water warning: do not drink water straight from the tap.", why[language], BOIL[language], drinkFrom(news, nameOf)[language], DOCTOR[language]].filter(Boolean).join("\n");
  }
  if (level === "careful") {
    return [hi ? "ध्यान दें: आज पानी उबालकर पिएँ।" : "Take care: boil your drinking water today.", why[language],
      hi ? "पानी में रंग या गंध हो, तो उसे उबालकर भी न पिएँ और यहाँ बताएँ।" : "If yours has a colour or smells, do not drink it even boiled, and tell this page."].join("\n");
  }
  if (level === "look") {
    return [hi ? "पीने से पहले नल का पानी देख लें।" : "Look at your tap water before you drink it.", why[language],
      hi ? "पानी साफ़ न दिखे या गंध आए, तो उसे न पिएँ और यहाँ बताएँ।" : "If yours is not clear, or smells, do not drink it and tell this page."].join("\n");
  }
  return hi ? "आज आपके पानी में कोई दिक्कत नहीं दिखी। कुछ बदले तो यहाँ बताएँ।" : "Nothing points to a problem with your water today. If that changes, tell this page.";
}

/** Why this building gets its message, in both languages, from facts only. `near` are the other buildings with dirty
 *  water on a day without a place, from dirtyNear(). While nobody can say which pipe it is, the level is "look". */
export function reasonFor({ me, place, facts, level, caseState, nameOf, news = [], near = [] }) {
  const n = facts.dirty;
  if (level === "look") {
    const names = (language, and) => near.map((id) => nameOf(id)[language]).join(and);
    return {
      en: `${names("en", " and ")} ${near.length === 1 ? "has" : "have"} bad water today. Nobody knows yet which pipe it comes in.`,
      hi: `आज ${names("hi", " और ")} में गंदा पानी आया है। अभी पता नहीं कि गंदगी किस पाइप में मिल रही है।`,
    };
  }
  const homes = { en: `${n} ${n === 1 ? "home" : "homes"} here ${n === 1 ? "says" : "say"} the water is dirty.`, hi: `यहाँ ${n} ${n === 1 ? "घर" : "घरों"} ने पानी गंदा बताया है।` };
  if (caseState === "closed" && news.some((n) => n.kind === "round")) {
    return { en: `${facts.clean} homes here looked at their taps after the leaking pipe was closed, and all say the water is clean.`, hi: `टूटी पाइप बंद होने के बाद यहाँ के ${facts.clean} घरों ने नल देखा और सबने पानी साफ़ बताया।` };
  }
  if (caseState === "closed") {
    return { en: `${facts.clean} homes here checked their taps after the repair and all say the water is clean.`, hi: `मरम्मत के बाद यहाँ के ${facts.clean} घरों ने नल देखा और सबने पानी साफ़ बताया।` };
  }
  if (["reopened", "asking"].includes(caseState)) {
    return caseState === "reopened"
      ? { en: `The department says it is fixed, but ${homes.en.charAt(0).toLowerCase()}${homes.en.slice(1)} The case stays open.`, hi: `विभाग का कहना है कि ठीक हो गया, लेकिन ${homes.hi} केस खुला है।` }
      : { en: "The department says it is fixed. Not enough homes here have checked their taps yet, so the case stays open.", hi: "विभाग का कहना है कि ठीक हो गया। अभी यहाँ के काफ़ी घरों ने नल नहीं देखा, इसलिए केस खुला है।" };
  }
  if (level === "none") {
    return place.kind === "none" && !near.length
      ? { en: "No trouble has been reported on your pipe.", hi: "आपकी पाइप पर कोई शिकायत नहीं है।" }
      : { en: "Dirty water has been reported nearby, but the answers say it is not on your pipe.", hi: "पास में गंदे पानी की शिकायत है, पर जवाबों के अनुसार वह आपकी पाइप पर नहीं है।" };
  }
  if (place.kind === "alone") {
    return {
      en: `${homes.en} No other building on our pipe has answered yet, so it can be the street pipe or our own tank. Look at the street tap, before the tank: if its water is clean, it is our tank.`,
      hi: `${homes.hi} हमारी पाइप की किसी और इमारत ने अभी जवाब नहीं दिया, इसलिए गंदगी सड़क की पाइप में भी हो सकती है और हमारी टंकी में भी। टंकी से पहले सड़क वाला नल देखें: वहाँ पानी साफ़ है तो गड़बड़ हमारी टंकी में है।`,
    };
  }
  if (place.kind === "tank" && place.before === me && place.heard === false) {
    return { en: `${homes.en} The street tap, before our tank, is clean, so look at our own roof tank first.`, hi: `${homes.hi} टंकी से पहले सड़क वाले नल का पानी साफ़ है, इसलिए पहले अपनी छत की टंकी देखें।` };
  }
  if (place.kind === "tank" && place.before === me) {
    return { en: `${homes.en} The buildings around you are clean, so look at your own roof tank first.`, hi: `${homes.hi} आस-पास की इमारतों में पानी साफ़ है, इसलिए पहले अपनी छत की टंकी देखें।` };
  }
  if (place.kind === "pipe" && level === "strong") {
    const at = nameOf(place.before);
    if (n === 0) {
      const strip = facts.chlorine === "none"
        ? { en: " A test strip here found almost no chlorine, which fits.", hi: " यहाँ टेस्ट स्ट्रिप में क्लोरीन भी लगभग नहीं मिली।" } : { en: "", hi: "" };
      return { en: `Nobody here has complained yet. But your water comes down the same pipe, after ${at.en}, where homes already say it is dirty.${strip.en}`, hi: `यहाँ अभी किसी ने शिकायत नहीं की। लेकिन आपका पानी उसी पाइप से, ${at.hi} के बाद आता है, जहाँ घर पानी को गंदा बता चुके हैं।${strip.hi}` };
    }
    // The water department has closed the pipe that comes to us, so the place is known.
    const shut = news.find((x) => ["wait", "round", "dry"].includes(x.kind) && x.pipe.to === me)?.pipe;
    if (shut) {
      return {
        en: `${homes.en} It gets in through the pipe from ${nameOf(shut.from).en} to us. That pipe leaks, and its valves are closed.`,
        hi: `${homes.hi} गंदगी ${nameOf(shut.from).hi} से हम तक आने वाली पाइप में मिल रही है। वह पाइप टूटी है और उसके वाल्व बंद हैं।`,
      };
    }
    if (place.before === me && place.heard === false) {
      return facts.pipeTap === "dirty"
        ? { en: `${homes.en} The street tap, before our tank, is dirty too, so it comes in the street pipe. No building before us has said yet that its water is clean, so nobody knows how far back it starts.`, hi: `${homes.hi} टंकी से पहले सड़क वाले नल का पानी भी गंदा है, यानी गंदगी सड़क की पाइप से आ रही है। हमसे पहले की किसी इमारत ने अभी पानी साफ़ नहीं बताया, इसलिए पता नहीं कि यह कितनी पीछे से आ रही है।` }
        : { en: `${homes.en} It most likely comes in the street pipe. No building before us has said yet that its water is clean, so nobody knows how far back it starts.`, hi: `${homes.hi} गंदगी शायद सड़क की पाइप से आ रही है। हमसे पहले की किसी इमारत ने अभी पानी साफ़ नहीं बताया, इसलिए पता नहीं कि यह कितनी पीछे से आ रही है।` };
    }
    return place.before === me
      ? { en: `${homes.en} The buildings before you on the pipe are clean, so the contamination enters just before you.`, hi: `${homes.hi} पाइप पर आपसे पहले की इमारतों में पानी साफ़ है, यानी गंदगी आपके ठीक पहले मिल रही है।` }
      : { en: `${homes.en} The contamination enters the pipe before ${at.en} and flows on to you.`, hi: `${homes.hi} गंदगी ${at.hi} से पहले पाइप में मिलकर आप तक आ रही है।` };
  }
  if (n === 0 && facts.chlorine === "none") {
    return { en: "Our water looks clear, but a test strip found almost no chlorine in it. Sewage uses up chlorine before anyone can see it.", hi: "हमारा पानी साफ़ दिखता है, पर टेस्ट स्ट्रिप में क्लोरीन लगभग नहीं मिली। गंदगी दिखने से पहले ही क्लोरीन को ख़त्म कर देती है।" };
  }
  return n > 0 ? homes : { en: "Homes on what may be your pipe say their water is dirty.", hi: "जो पाइप शायद आपकी भी है, उस पर घरों ने पानी गंदा बताया है।" };
}

/**
 * The letter for the water department. It has counts and places, never a name, a flat or a
 * phone number. `rows` are the buildings on the dirty stretch. `shut` is the pipe the department has
 * closed already: {from, to, turned, since}.
 */
export function departmentLetter({ place, rows, roads, notes, names, day, town, closed = 0, shut = null, dayOf = (d) => `Day ${d}` }) {
  const lines = [
    "To the Executive Engineer, Water Supply",
    "",
    place.kind === "alone" ? `Subject: Dirty drinking water at ${names(place.before)}, ${town}` : `Subject: Sewage may be entering the drinking water pipe before ${names(place.before)}, ${town}`,
    "",
    `${dayOf(day)}: what residents say about their taps, in the ${rows.length === 1 ? "building" : `${rows.length} buildings`}${place.kind === "alone" ? "" : " on this stretch of pipe"}:`,
    ...rows.map((r) => `- ${r.name} (water arrives ${r.arrives}): ${r.dirty + r.clean ? `${r.dirty} ${r.dirty === 1 ? "home" : "homes"} dirty, ${r.clean} clean` : "no answers yet"}${r.chlorine === "none" ? ", almost no chlorine on a test strip" : ""}`),
    "",
    place.kind === "alone" ? "No other building on this pipe has reported yet, so it can be the street pipe or this building's own tank."
      : place.kind === "tank"
      ? `${place.heard === false ? "The street tap outside is clean" : `The buildings around ${names(place.before)} are clean`}, so its own roof tank is the likely cause.`
      : place.heard === false
      ? `It most likely comes in the street pipe. No building before ${names(place.before)} has said yet that its water is clean, so the dirty stretch may start further back.`
      : `Buildings that get water earlier are clean. Everything points to the stretch just before ${names(place.before)}.`,
    ...(roads.length ? [`Pipes to check first: ${roads.map((r) => `${r.name} to ${names(place.before)} (${Math.round(r.chance * 100)}%)`).join(", ")}.`] : []),
    ...(notes.length ? ["", "What buildings wrote on their own sites:", ...notes.map((n) => `- ${n.name}, ${dayOf(n.day).replace(/^Day/, "day")}: ${n.text}`)] : []),
    "",
    shut
      ? `Your website says that the pipe from ${names(shut.from)} to ${names(shut.to)} was closed ${shut.since < day ? `on ${dayOf(shut.since).replace(/^Day/, "day")}` : `at ${shut.turned} today`}. Please replace the leaking part, and test the water before you open the pipe again. Residents will check their taps after the repair. The case closes when they say the water is clean.`
      : `Please ${place.kind === "alone" ? "test the water in the street pipe outside the building" : place.kind === "pipe" ? "close the valves around this stretch, bring water by another pipe if one can, and test and open the pipe there" : "test the water on this stretch and open the pipe there"}. Residents will check their taps after the repair. The case closes when they say the water is clean.`,
    ...(closed > 0 && !shut ? ["", `Until then, ${closed === 1 ? "the building on this stretch is" : `the ${closed} buildings on this stretch are`} asked to keep the valves of their tanks closed. Please send them drinking water by tanker.`] : []),
    "",
    "This letter has no names, flat numbers or phone numbers. We can arrange access to any building on request.",
  ];
  return lines.join("\n");
}
