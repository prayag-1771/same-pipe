// An invented town. No building, person or answer here is real. What goes wrong follows what was reported from
// Bhagirathpura, Indore, in December 2025: sewage in a drinking water pipe, complaints that nobody put together, and
// "repaired" too early. What is new is that the buildings' websites ask each other.
//
// x and y are metres. `arrives` is when the morning water reaches the building.
// `days` is what each building's own site publishes on each day of the replay: how many
// homes last said "dirty" or "clean", never which homes. `chlorine` is what a strip in the street
// tap showed that day: "none" for almost none, or "ok".
// `came` is when someone pressed "the water has come" that day. On day 3 only the first buildings have it when the
// first home reports, and on day 4 the whole supply is nine minutes late. There the four buildings behind the closed
// pipe get it later still, because it comes round by Green Park.
// Day 3 is the day that counts. `reported` is when the first home says its water is brown. Its building's website asks
// all the others at once. Four have an answer from the last two days. Lakeview Towers, Palm Grove and the school have
// none, so their secretaries are asked: `question` is when, and `looked` is when they pressed one glass.
// The school is closed at that hour: `opens` is when somebody is there. So two pipes stay possible, and no valve moves.
// But its website's assistant can still read the guard's logbook, and `told` is what it told the assistant that asked:
// whether a drain broke or the road was dug up, on whose side, and on which day. The book itself stays with the school.
// Two pipes leak. The second one shows only on day 4, when the first is closed and clean water passes Lakeview Towers.

export const TOWN = {
  name: "Motipura",
  today: 3,
  lastDay: 5,
  days: [
    { day: 1, title: "Day 1", what: "A road is dug up near the school", whatHi: "स्कूल के पास सड़क खुदी" },
    { day: 2, title: "Day 2", what: "All answers still say clean", whatHi: "सब जवाब अब भी साफ़ बताते हैं" },
    { day: 3, title: "Day 3", what: "One report, and the pipe is found", whatHi: "एक शिकायत, और टूटी पाइप मिली" },
    { day: 4, title: "Day 4", what: "Two buildings clean, two still dirty", whatHi: "दो इमारतें साफ़, दो अब भी गंदी" },
    { day: 5, title: "Day 5", what: "Both leaking pipes are replaced", whatHi: "दोनों टूटी पाइप बदली गईं" },
  ],
};

/** Which building or main really feeds each building. The websites never read this: they have to work
 *  it out. Only the blind test on the front page uses it, to know what broke. */
export const FEEDS = { shanti: "main", vidyalaya: "shanti", gulmohar: "vidyalaya", lakeview: "gulmohar", saikrupa: "lakeview", ashirwad: "saikrupa", palm: "shanti", greenpark: "palm" };

/** The first building behind the leak that is there on the third morning. Only the try-out uses it, to know what the
 *  asked buildings really have in their taps. */
export const LEAK_BEFORE = "gulmohar";

const claim = (day, text) => ({ day, text });
const FIRST_CLAIM = claim(4, "Leaking pipe outside the school closed. Problem resolved.");
const SECOND_CLAIM = claim(5, "Both leaking pipes replaced, lines flushed.");

export const BUILDINGS = [
  {
    id: "shanti", name: "Shanti Kunj", nameHi: "शांति कुंज", kind: "housing society", homes: 24, x: 120, y: 300, arrives: "06:00", fedBy: "main",
    came: { 1: "06:00", 2: "06:01", 3: "06:00", 4: "06:09", 5: "06:00" },
    neighbours: ["vidyalaya", "palm"],
    days: { 1: [0, 3], 2: [0, 3], 3: [0, 0], 4: [0, 4], 5: [0, 4] },
    notes: [{ day: 1, kind: "other", text: "Our water comes straight from the overhead tank on Tank Road. The valve man told us." }],
  },
  {
    id: "vidyalaya", name: "Saraswati School", nameHi: "सरस्वती विद्यालय", kind: "school", homes: 6, x: 240, y: 285, arrives: "06:04",
    neighbours: ["shanti", "gulmohar", "palm"], opens: "08:00", question: { 3: { by: "gulmohar", at: "06:10" } },
    days: { 1: [0, 0], 2: [0, 0], 3: [0, 0], 4: [0, 4], 5: [0, 4] },
    told: { 3: { by: "gulmohar", at: "06:15", list: [{ what: "drain", beside: "gulmohar", day: 1 }] } },
    // The logbook at the gate. The guard writes in Hindi, the office in English, and most of it is about other things.
    // Three entries speak of a drain, and only one of them broke in the street: a search for words is not enough here.
    notes: [
      { day: 1, at: "08:05", text: "Assembly bell not working. Electrician called." },
      { day: 1, at: "10:30", text: "कक्षा 6 ने पोस्टर बनाए: शांति कुंज की तरफ़ वाली नाली साफ़ रखो।" },
      { day: 1, at: "11:20", text: "गेट 2 के बाहर, गुलमोहर की तरफ़, इंटरनेट केबल के लिए सड़क खोदी गई। मज़दूरों से नाली की पाइप टूट गई।" },
      { day: 1, at: "17:40", text: "मज़दूर शाम को गड्ढा मिट्टी से भरकर चले गए।" },
      { day: 2, at: "09:15", text: "कक्षा 4 की एक छात्रा सीढ़ी से गिर गई। माँ को फ़ोन किया।" },
      { day: 2, at: "11:50", text: "Boys' toilet drain blocked. Sweeper cleared it." },
      { day: 2, at: "13:00", text: "Milk van parked in front of Gate 1 again." },
      { day: 2, at: "16:30", text: "गेट 2 के बाहर बदबू आ रही है।" },
      { day: 2, at: "19:00", text: "स्कूल बंद किया। सुबह 08:00 बजे खुलेगा।" },
      { day: 4, at: "11:10", text: "जल विभाग के लोग आए। गेट 2 के बाहर की पाइप बदल दी।" },
    ],
  },
  {
    id: "gulmohar", name: "Gulmohar Residency", nameHi: "गुलमोहर रेज़िडेंसी", kind: "housing society", homes: 32, x: 360, y: 325, arrives: "06:08",
    came: { 1: "06:08", 2: "06:09", 3: "06:08", 4: "06:25", 5: "06:08" },
    neighbours: ["vidyalaya", "lakeview", "palm", "greenpark"],
    days: { 1: [0, 0], 2: [0, 0], 3: [1, 0], 4: [0, 5], 5: [0, 6] }, reported: { 3: "06:10" },
    colours: ["brown"], smell: true, claims: [FIRST_CLAIM, SECOND_CLAIM],
    notes: [{ day: 2, kind: "other", text: "Our own tank was cleaned last week, so we do not think it is the tank." }],
  },
  {
    id: "lakeview", name: "Lakeview Towers", nameHi: "लेकव्यू टावर्स", kind: "housing society", homes: 40, x: 470, y: 355, arrives: "06:12",
    came: { 2: "06:13", 4: "06:30", 5: "06:12" },
    neighbours: ["gulmohar", "saikrupa"], pipeTap: { 3: "dirty" }, question: { 3: { by: "gulmohar", at: "06:10" } }, looked: { 3: "06:14" },
    days: { 1: [0, 0], 2: [0, 0], 3: [1, 0], 4: [0, 5], 5: [0, 5] }, colours: ["brown"], claims: [FIRST_CLAIM, SECOND_CLAIM],
    notes: [],
  },
  {
    id: "saikrupa", name: "Sai Krupa Society", nameHi: "साईं कृपा सोसाइटी", kind: "housing society", homes: 18, x: 560, y: 435, arrives: "06:16",
    came: { 1: "06:16", 4: "06:33", 5: "06:17" },
    neighbours: ["lakeview", "ashirwad"], pipeTap: { 4: "dirty" },
    days: { 1: [0, 0], 2: [0, 2], 3: [0, 0], 4: [3, 1], 5: [0, 4] }, reported: { 4: "06:36" }, colours: ["yellow"], smell: true, claims: [FIRST_CLAIM, SECOND_CLAIM],
    notes: [],
  },
  {
    id: "ashirwad", name: "Ashirwad Apartments", nameHi: "आशीर्वाद अपार्टमेंट्स", kind: "housing society", homes: 28, x: 650, y: 535, arrives: "06:21",
    came: { 4: "06:38", 5: "06:21" },
    neighbours: ["saikrupa"], chlorine: { 4: "none" },
    days: { 1: [0, 2], 2: [0, 0], 3: [0, 0], 4: [3, 1], 5: [0, 4] }, reported: { 4: "06:41" }, colours: ["yellow"], claims: [FIRST_CLAIM, SECOND_CLAIM],
    notes: [{ day: 3, kind: "other", text: "Reminder: monthly meeting on Sunday at 6 pm." }],
  },
  {
    id: "palm", name: "Palm Grove", nameHi: "पाम ग्रोव", kind: "housing society", homes: 20, x: 250, y: 410, arrives: "06:06",
    came: { 1: "06:06", 2: "06:07", 3: "06:06", 5: "06:06" },
    neighbours: ["shanti", "vidyalaya", "gulmohar", "greenpark"], pipeTap: { 3: "clean" }, question: { 3: { by: "gulmohar", at: "06:10" } }, looked: { 3: "06:12" },
    days: { 1: [0, 0], 2: [0, 0], 3: [0, 1], 4: [0, 4], 5: [0, 4] },
    notes: [],
  },
  {
    id: "greenpark", name: "Green Park", nameHi: "ग्रीन पार्क", kind: "housing society", homes: 16, x: 345, y: 495, arrives: "06:10",
    came: { 1: "06:10", 4: "06:19", 5: "06:11" },
    neighbours: ["palm", "gulmohar"], pipeTap: { 5: "clean" },
    days: { 1: [0, 2], 2: [0, 2], 3: [0, 0], 4: [0, 3], 5: [4, 0] }, reported: { 5: "06:19" }, colours: ["yellow"],
    notes: [{ day: 5, kind: "other", text: "The lid of our roof tank was found open after the wind." }],
  },
];
