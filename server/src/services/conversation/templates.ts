/**
 * @file Every sentence a customer can receive, in four languages. The LLM never
 * writes customer text, so no refund or discount can ever be promised.
 *
 * Connected to: `recovery/engine` returns {@link Reply} values; the agent graph
 * and `ConversationService` render them with {@link render}.
 */
import type { Slot } from "../tms/types.js";
import type { Language } from "../understanding/types.js";

export type Reply =
  | { key: "open"; reason: string; name: string; brand: string; tone?: "friendly" | "formal"; canPrepay?: boolean; canFixAddress?: boolean }
  | { key: "confirmSlot"; date: string; slot: Slot }
  | { key: "confirmAddress"; address: string }
  | { key: "doneReattempt"; date: string; slot: Slot }
  | { key: "donePrepaid"; link: string }
  | {
      key:
        | "confirmPrepaid" | "confirmRto" | "doneAddress" | "doneRto" | "optedOut" | "politeClose"
        | "noPromise" | "redirect" | "whatInstead" | "yesOrNo" | "askAddress" | "askCod" | "askSlot"
        | "askDate" | "tooLate" | "noSunday" | "badPincode" | "unservedPincode" | "askHouse"
        | "askPincode" | "handoff" | "pending" | "failed" | "reminder" | "allSet" | "notAllowed" | "askStop" | "checkOrdered" | "askWanted";
    };

type Row = Record<Language, string>;
const row = (en: string, hinglish: string, hi: string, ta: string): Row => ({ en, hinglish, hi, ta });

const TEXT: Record<Exclude<Reply["key"], "open">, Row> = {
  confirmSlot: row(
    "Just to confirm: deliver on {date}, {slot}. Shall I book it? (yes/no)",
    "Confirm kar dein: {date} ko {slot} delivery. Book kar doon? (haan/nahi)",
    "पुष्टि करें: {date} को {slot} डिलीवरी। क्या मैं बुक कर दूँ? (हाँ/नहीं)",
    "உறுதிப்படுத்தவும்: {date} அன்று {slot} டெலிவரி. பதிவு செய்யலாமா? (ஆம்/இல்லை)"),
  confirmAddress: row(
    "New address: {address}. Is this correct? (yes/no)",
    "Naya address: {address}. Sahi hai? (haan/nahi)",
    "नया पता: {address}। क्या यह सही है? (हाँ/नहीं)",
    "புதிய முகவரி: {address}. இது சரியா? (ஆம்/இல்லை)"),
  confirmPrepaid: row(
    "Shall I switch this order to online payment? A payment link will be sent to you. (yes/no)",
    "Order ko online payment pe kar doon? Aapko payment link bheja jayega. (haan/nahi)",
    "क्या इस ऑर्डर को ऑनलाइन भुगतान में बदल दूँ? आपको भुगतान लिंक भेजा जाएगा। (हाँ/नहीं)",
    "இந்த ஆர்டரை ஆன்லைன் கட்டணமாக மாற்றலாமா? உங்களுக்கு கட்டண இணைப்பு அனுப்பப்படும். (ஆம்/இல்லை)"),
  confirmRto: row(
    "Understood. Shall I cancel the delivery and return the parcel? (yes/no)",
    "Theek hai. Delivery cancel karke parcel wapas bhej doon? (haan/nahi)",
    "ठीक है। क्या डिलीवरी रद्द करके पार्सल वापस भेज दूँ? (हाँ/नहीं)",
    "சரி. டெலிவரியை ரத்து செய்து பார்சலைத் திருப்பி அனுப்பலாமா? (ஆம்/இல்லை)"),
  doneReattempt: row(
    "Done. Your delivery is booked for {date}, {slot}.",
    "Ho gaya. Aapki delivery {date} ko {slot} book ho gayi hai.",
    "हो गया। आपकी डिलीवरी {date} को {slot} के लिए बुक हो गई है।",
    "முடிந்தது. உங்கள் டெலிவரி {date} அன்று {slot} பதிவு செய்யப்பட்டது."),
  doneAddress: row(
    "Done. Your address is updated for the next delivery attempt.",
    "Ho gaya. Agli delivery ke liye address update ho gaya hai.",
    "हो गया। अगली डिलीवरी के लिए आपका पता अपडेट हो गया है।",
    "முடிந்தது. அடுத்த டெலிவரிக்கு உங்கள் முகவரி புதுப்பிக்கப்பட்டது."),
  donePrepaid: row(
    "Done. Please pay using this link: {link}",
    "Ho gaya. Is link se payment kar dijiye: {link}",
    "हो गया। कृपया इस लिंक से भुगतान करें: {link}",
    "முடிந்தது. இந்த இணைப்பில் பணம் செலுத்தவும்: {link}"),
  doneRto: row(
    "Done. The parcel will be returned. Thank you.",
    "Ho gaya. Parcel wapas bhej diya jayega. Dhanyavaad.",
    "हो गया। पार्सल वापस भेज दिया जाएगा। धन्यवाद।",
    "முடிந்தது. பார்சல் திருப்பி அனுப்பப்படும். நன்றி."),
  optedOut: row(
    "You will not receive any more messages from us.",
    "Ab aapko hamare messages nahi aayenge.",
    "अब आपको हमारे संदेश नहीं मिलेंगे।",
    "இனி எங்களிடமிருந்து செய்திகள் வராது."),
  politeClose: row(
    "Sorry for the trouble. I will close this chat. Our delivery support team can help if you need anything.",
    "Pareshani ke liye sorry. Main chat band kar raha hoon. Zaroorat ho to hamari support team madad karegi.",
    "असुविधा के लिए क्षमा करें। मैं यह चैट बंद कर रहा हूँ। ज़रूरत हो तो हमारी सहायता टीम मदद करेगी।",
    "சிரமத்திற்கு வருந்துகிறோம். இந்த உரையாடலை முடிக்கிறேன். தேவைப்பட்டால் எங்கள் உதவிக் குழு உதவும்."),
  noPromise: row(
    "I can't change the price or offer refunds. I can book another delivery, or return the parcel. Which would you like?",
    "Main price change ya refund nahi de sakta. Dobara delivery book kar sakta hoon ya parcel wapas bhej sakta hoon. Aap kya chahenge?",
    "मैं कीमत नहीं बदल सकता और रिफंड नहीं दे सकता। दोबारा डिलीवरी बुक कर सकता हूँ या पार्सल वापस भेज सकता हूँ। आप क्या चाहेंगे?",
    "விலையை மாற்றவோ பணத்தைத் திருப்பித் தரவோ என்னால் முடியாது. மீண்டும் டெலிவரி செய்யலாம் அல்லது பார்சலைத் திருப்பி அனுப்பலாம். எது வேண்டும்?"),
  redirect: row(
    "I can only help with this delivery. When should we deliver it?",
    "Main sirf is delivery mein madad kar sakta hoon. Kab deliver karein?",
    "मैं सिर्फ़ इस डिलीवरी में मदद कर सकता हूँ। कब डिलीवर करें?",
    "இந்த டெலிவரிக்கு மட்டுமே என்னால் உதவ முடியும். எப்போது டெலிவரி செய்யலாம்?"),
  whatInstead: row(
    "No problem. What would you like instead?",
    "Koi baat nahi. Phir aap kya chahenge?",
    "कोई बात नहीं। फिर आप क्या चाहेंगे?",
    "பரவாயில்லை. வேறு என்ன வேண்டும்?"),
  askStop: row(
    "Do you want us to stop messaging you? (yes/no)",
    "Kya aap chahte hain ki hum message karna band kar dein? (haan/nahi)",
    "क्या आप चाहते हैं कि हम संदेश भेजना बंद कर दें? (हाँ/नहीं)",
    "உங்களுக்குச் செய்தி அனுப்புவதை நிறுத்த வேண்டுமா? (ஆம்/இல்லை)"),
  checkOrdered: row(
    "Sorry about that. Sometimes someone at home places the order. If nobody did, shall I cancel it and return the parcel? (yes = return it, no = someone ordered it)",
    "Maaf kijiye. Kabhi ghar mein koi aur order kar deta hai. Agar kisi ne nahi kiya, to cancel karke parcel wapas bhej doon? (haan = wapas bhejein, nahi = kisi ne order kiya hai)",
    "क्षमा करें। कभी-कभी घर का कोई सदस्य ऑर्डर कर देता है। अगर किसी ने नहीं किया, तो क्या रद्द करके पार्सल वापस भेज दूँ? (हाँ = वापस भेजें, नहीं = किसी ने ऑर्डर किया है)",
    "மன்னிக்கவும். சில நேரம் வீட்டில் வேறொருவர் ஆர்டர் செய்திருக்கலாம். யாரும் செய்யவில்லை என்றால், ரத்து செய்து பார்சலைத் திருப்பி அனுப்பலாமா? (ஆம் = திருப்பி அனுப்பு, இல்லை = ஒருவர் ஆர்டர் செய்தார்)"),
  askWanted: row(
    "Thanks for checking. Would you like to receive it? Tell me a day and time, or say cancel.",
    "Check karne ke liye dhanyavaad. Kya aap parcel lena chahenge? Din aur time bataiye, ya cancel likhiye.",
    "जाँचने के लिए धन्यवाद। क्या आप पार्सल लेना चाहेंगे? दिन और समय बताएँ, या रद्द लिखें।",
    "சரிபார்த்ததற்கு நன்றி. பார்சலைப் பெற விரும்புகிறீர்களா? நாள், நேரம் தெரிவிக்கவும், அல்லது ரத்து என அனுப்பவும்."),
  yesOrNo: row(
    "Please reply yes or no.",
    "Please haan ya nahi mein jawab dijiye.",
    "कृपया हाँ या नहीं में जवाब दें।",
    "தயவுசெய்து ஆம் அல்லது இல்லை என்று பதிலளிக்கவும்."),
  askAddress: row(
    "Please send your house number and street, a landmark, and the 6-digit pincode.",
    "Apna house number aur street, landmark aur 6 digit pincode bhejiye.",
    "कृपया मकान नंबर और गली, लैंडमार्क और 6 अंकों का पिनकोड भेजें।",
    "உங்கள் வீட்டு எண் மற்றும் தெரு, அடையாளக் குறி, 6 இலக்க பின்கோடு அனுப்பவும்."),
  askCod: row(
    "Would you like to pay online, or should we come again when you have the cash (which day and time)?",
    "Online pay karenge, ya cash ke saath dobara aayein (kaunsa din aur time)?",
    "क्या आप ऑनलाइन भुगतान करेंगे, या नकद होने पर हम दोबारा आएँ (कौन सा दिन और समय)?",
    "ஆன்லைனில் செலுத்துகிறீர்களா, அல்லது பணம் இருக்கும்போது மீண்டும் வர வேண்டுமா (எந்த நாள், நேரம்)?"),
  askSlot: row(
    "Which time suits you: morning, afternoon or evening?",
    "Kaunsa time theek rahega: subah, dopahar ya shaam?",
    "कौन सा समय ठीक रहेगा: सुबह, दोपहर या शाम?",
    "எந்த நேரம் வசதி: காலை, மதியம் அல்லது மாலை?"),
  askDate: row(
    "Which day and time should we deliver? (today to 3 days ahead, not Sunday)",
    "Kis din aur kis time deliver karein? (aaj se 3 din tak, Sunday nahi)",
    "किस दिन और किस समय डिलीवर करें? (आज से 3 दिन तक, रविवार नहीं)",
    "எந்த நாள், எந்த நேரம் டெலிவரி செய்யலாம்? (இன்று முதல் 3 நாட்களுக்குள், ஞாயிறு தவிர)"),
  tooLate: row(
    "We can only book up to 3 days ahead. Which day within that works?",
    "Hum sirf 3 din aage tak book kar sakte hain. Us beech kaunsa din theek hai?",
    "हम केवल 3 दिन आगे तक बुक कर सकते हैं। उनमें से कौन सा दिन ठीक है?",
    "3 நாட்கள் வரை மட்டுமே பதிவு செய்ய முடியும். அதற்குள் எந்த நாள் வசதி?"),
  noSunday: row(
    "We don't deliver on Sundays. Which other day works?",
    "Sunday ko delivery nahi hoti. Koi aur din batayiye?",
    "रविवार को डिलीवरी नहीं होती। कोई और दिन बताएँ?",
    "ஞாயிற்றுக்கிழமை டெலிவரி இல்லை. வேறு எந்த நாள் வசதி?"),
  badPincode: row(
    "That pincode doesn't look right. Please send the 6-digit pincode.",
    "Yeh pincode sahi nahi lag raha. 6 digit pincode bhejiye.",
    "यह पिनकोड सही नहीं लग रहा। कृपया 6 अंकों का पिनकोड भेजें।",
    "இந்த பின்கோடு சரியாகத் தெரியவில்லை. 6 இலக்க பின்கோடை அனுப்பவும்."),
  unservedPincode: row(
    "We don't deliver to that pincode. Please check it, or send another address.",
    "Is pincode par delivery nahi hoti. Check karke bhejiye ya doosra address dijiye.",
    "इस पिनकोड पर डिलीवरी नहीं होती। कृपया जाँचें या दूसरा पता भेजें।",
    "இந்த பின்கோடில் டெலிவரி இல்லை. சரிபார்க்கவும் அல்லது வேறு முகவரி அனுப்பவும்."),
  askHouse: row(
    "Please also send the house number and street.",
    "House number aur street bhi bhejiye.",
    "कृपया मकान नंबर और गली भी भेजें।",
    "வீட்டு எண் மற்றும் தெருவையும் அனுப்பவும்."),
  askPincode: row(
    "Please also send the 6-digit pincode.",
    "6 digit pincode bhi bhejiye.",
    "कृपया 6 अंकों का पिनकोड भी भेजें।",
    "6 இலக்க பின்கோடையும் அனுப்பவும்."),
  handoff: row(
    "I'm passing this to our delivery team. They will help you.",
    "Main ise hamari delivery team ko de raha hoon. Woh aapki madad karenge.",
    "मैं इसे हमारी डिलीवरी टीम को सौंप रहा हूँ। वे आपकी मदद करेंगे।",
    "இதை எங்கள் டெலிவரி குழுவிடம் ஒப்படைக்கிறேன். அவர்கள் உதவுவார்கள்."),
  pending: row(
    "I couldn't get confirmation from our system yet. Our team will check and update you.",
    "System se abhi confirmation nahi mila. Hamari team check karke batayegi.",
    "सिस्टम से अभी पुष्टि नहीं मिली। हमारी टीम जाँच कर आपको बताएगी।",
    "எங்கள் அமைப்பிலிருந்து இன்னும் உறுதி கிடைக்கவில்லை. எங்கள் குழு சரிபார்த்துத் தெரிவிக்கும்."),
  failed: row(
    "I couldn't make that change. Our team will contact you.",
    "Yeh change nahi ho paya. Hamari team aapse contact karegi.",
    "यह बदलाव नहीं हो पाया। हमारी टीम आपसे संपर्क करेगी।",
    "இந்த மாற்றத்தைச் செய்ய முடியவில்லை. எங்கள் குழு உங்களைத் தொடர்பு கொள்ளும்."),
  allSet: row(
    "You're all set, your request is saved. To change the day or time, just tell me.",
    "Sab set hai, aapki request save ho gayi hai. Din ya time badalna ho to bataiye.",
    "आपका अनुरोध सहेज लिया गया है। दिन या समय बदलना हो तो बताएँ।",
    "உங்கள் கோரிக்கை பதிவாகிவிட்டது. நாள் அல்லது நேரத்தை மாற்ற வேண்டுமானால் சொல்லுங்கள்."),
  notAllowed: row(
    "That option isn't available for this order. You can ask for another delivery day, or our team can help.",
    "Is order ke liye yeh option available nahi hai. Aap doosra delivery din bata sakte hain, ya hamari team madad karegi.",
    "इस ऑर्डर के लिए यह विकल्प उपलब्ध नहीं है। आप डिलीवरी का दूसरा दिन बता सकते हैं, या हमारी टीम मदद करेगी।",
    "இந்த ஆர்டருக்கு அந்த வசதி இல்லை. வேறு டெலிவரி நாளைத் தெரிவிக்கலாம், அல்லது எங்கள் குழு உதவும்."),
  reminder: row(
    "Reminder: your parcel is still waiting. Reply with a day and time, or STOP to opt out.",
    "Reminder: aapka parcel abhi pending hai. Din aur time batayiye, ya band karne ke liye STOP likhiye.",
    "याद दिला दें: आपका पार्सल अभी बाकी है। दिन और समय बताएँ, या बंद करने के लिए STOP लिखें।",
    "நினைவூட்டல்: உங்கள் பார்சல் காத்திருக்கிறது. நாள், நேரம் தெரிவிக்கவும், அல்லது நிறுத்த STOP என அனுப்பவும்."),
};

const PROBLEM: Record<string, Row> = {
  CUSTOMER_NOT_REACHABLE: row("we couldn't reach you", "aapse contact nahi ho paya", "आपसे संपर्क नहीं हो पाया", "உங்களைத் தொடர்பு கொள்ள முடியவில்லை"),
  ADDRESS_ISSUE: row("there was a problem with the address", "address mein problem thi", "पते में समस्या थी", "முகவரியில் சிக்கல் இருந்தது"),
  FUTURE_DELIVERY_REQUESTED: row("you asked us to come later", "aapne baad mein aane ko kaha tha", "आपने बाद में आने को कहा था", "பிறகு வரச் சொன்னீர்கள்"),
  CUSTOMER_REFUSED: row("the parcel was not accepted", "parcel accept nahi hua", "पार्सल स्वीकार नहीं हुआ", "பார்சல் பெறப்படவில்லை"),
  COD_NOT_READY: row("cash was not ready", "cash ready nahi tha", "नकद तैयार नहीं था", "பணம் தயாராக இல்லை"),
};

const GREETING: Record<"friendly" | "formal", Row> = {
  friendly: row("Hi {name}", "Hi {name}", "नमस्ते {name}", "வணக்கம் {name}"),
  formal: row("Dear {name}", "Namaste {name} ji", "आदरणीय {name} जी", "மதிப்பிற்குரிய {name} அவர்களே"),
};

const OPENING = row(
  "{greeting}, this is delivery support for your {brand} order. Delivery failed because {problem}. {question}",
  "{greeting}, aapke {brand} order ki delivery support. Delivery nahi ho payi kyunki {problem}. {question}",
  "{greeting}, आपके {brand} ऑर्डर की डिलीवरी सहायता। डिलीवरी नहीं हो पाई क्योंकि {problem}। {question}",
  "{greeting}, உங்கள் {brand} ஆர்டரின் டெலிவரி உதவி. {problem}, அதனால் டெலிவரி ஆகவில்லை. {question}");

const OPENING_QUESTION: Record<string, Exclude<Reply["key"], "open">> = {
  ADDRESS_ISSUE: "askAddress",
  COD_NOT_READY: "askCod",
};

const SLOTS: Record<Slot, Row> = {
  morning: row("in the morning", "subah", "सुबह", "காலையில்"),
  afternoon: row("in the afternoon", "dopahar mein", "दोपहर", "மதியம்"),
  evening: row("in the evening", "shaam ko", "शाम", "மாலையில்"),
};

const LOCALE: Record<Language, string> = { en: "en-IN", hinglish: "en-IN", hi: "hi-IN", ta: "ta-IN" };

const formatDate = (date: string, language: Language): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(LOCALE[language], {
    weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
  });

const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (_match, key: string) => values[key] ?? "");

/** Produces the customer-facing text for a reply. */
export function render(reply: Reply, language: Language): string {
  if (reply.key === "open") {
    // Do not invite an option the brand has switched off.
    const blocked =
      (reply.reason === "COD_NOT_READY" && reply.canPrepay === false) ||
      (reply.reason === "ADDRESS_ISSUE" && reply.canFixAddress === false);
    const question = TEXT[blocked ? "askDate" : (OPENING_QUESTION[reply.reason] ?? "askDate")][language];
    const greeting = fill(GREETING[reply.tone ?? "friendly"][language], { name: reply.name });
    return fill(OPENING[language], {
      greeting, brand: reply.brand, problem: PROBLEM[reply.reason]?.[language] ?? "", question,
    });
  }
  const values: Record<string, string> = {};
  if ("date" in reply) values.date = formatDate(reply.date, language);
  if ("slot" in reply) values.slot = SLOTS[reply.slot][language];
  if ("address" in reply) values.address = reply.address;
  if ("link" in reply) values.link = reply.link;
  return fill(TEXT[reply.key][language], values);
}
