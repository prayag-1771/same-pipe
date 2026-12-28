// The words that differ on a real building's page. There the answers are real, and everyone in the building
// sees the counts. Loaded over words.js.
export const LIVE_WORDS = {
  en: {
    allEight: "About Same Pipe", tapFine: "No name, flat or phone number is asked. Everyone sees how many homes answered, never which ones.",
    waterFine: "Everyone in our building and on the pipe can see this.", nearAdded: "Added. Our building and the neighbours' assistants can read it.", nearHint: "Road dug up outside the gate",
    needKey: "To answer, open the link that our building shared with its homes.", already: "Somebody here has already told this today.", busy: "Many answers came in at once. Please try again later.", notSaved: "That was not saved. Please try again.",
    nearStreetDirty: "The street tap, before our tank, is dirty", nearStreetClean: "The street tap, before our tank, is clean", nearRepaired: "The department says the pipe is repaired", streetTap: { dirty: "The street tap is dirty", clean: "The street tap is clean" },
    inviteTell: "Invite a neighbour on WhatsApp", neighbourAddress: "A neighbour has a page already? Its address", askToAdd: "Ask it to add us", silentOne: "did not answer",
    inviteText: (name, page, form) => `${name} now has a page that says whether our tap water is safe and when it comes: ${page}\nIf your building is on the same pipe, give it a page too. Then we can find out together where dirty water gets in: ${form}`,
    askThanksText: (name, says) => `Counted: ${says === "clean" ? "clear" : "dirty"}. ${name} has your answer. That is all.`, askedAgain: "This page asks them again every minute.",
    foot2: "This page belongs to our building. Same Pipe is an independent project and is not run by any water department.",
  },
  hi: {
    allEight: "Same Pipe के बारे में", tapFine: "नाम, फ़्लैट या फ़ोन नंबर नहीं पूछा जाता। सबको बस इतना दिखता है कि कितने घरों ने बताया, यह नहीं कि किसने।",
    waterFine: "हमारी इमारत और पाइप की बाकी इमारतें यह देख सकती हैं।", nearAdded: "जोड़ दिया। हमारी इमारत और पड़ोसियों के सहायक इसे पढ़ सकते हैं।", nearHint: "गेट के बाहर सड़क खोदी गई",
    needKey: "जवाब देने के लिए वह लिंक खोलें जो इमारत ने अपने घरों को भेजा है।", already: "आज यहाँ कोई पहले ही बता चुका है।", busy: "एक साथ बहुत जवाब आए। थोड़ी देर बाद कोशिश करें।", notSaved: "यह सेव नहीं हुआ। फिर से कोशिश करें।",
    nearStreetDirty: "टंकी से पहले वाले सड़क के नल का पानी गंदा है", nearStreetClean: "टंकी से पहले वाले सड़क के नल का पानी साफ़ है", nearRepaired: "विभाग का कहना है कि पाइप ठीक हो गई", streetTap: { dirty: "सड़क वाले नल का पानी गंदा है", clean: "सड़क वाले नल का पानी साफ़ है" },
    inviteTell: "पड़ोसी को WhatsApp पर बुलाएँ", neighbourAddress: "पड़ोसी का पेज पहले से है? उसका पता", askToAdd: "उनसे हमें जोड़ने को कहें", silentOne: "जवाब नहीं मिला",
    inviteText: (name, page, form) => `${name} का अब एक पेज है, जो बताता है कि नल का पानी ठीक है या नहीं और कब आता है: ${page}\nआपकी इमारत उसी पाइप पर हो, तो उसका भी पेज बनाएँ। फिर हम मिलकर पता लगा सकते हैं कि गंदा पानी कहाँ मिलता है: ${form}`,
    askThanksText: (name, says) => `गिन लिया: ${says === "clean" ? "साफ़" : "गंदा"}। आपका जवाब ${name} को मिल गया। बस इतना ही।`, askedAgain: "यह पेज हर मिनट उनसे फिर पूछता है।",
    foot2: "यह पेज हमारी इमारत का है। Same Pipe एक स्वतंत्र प्रोजेक्ट है, किसी जल विभाग का नहीं।",
  },
};
