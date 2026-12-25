/**
 * @file The chat page's own labels in the customer's language. Messages from the
 * agent are already translated on the server.
 *
 * Connected to: used by `pages/CustomerChat`.
 */
export interface ChatText {
  support: string;
  online: string;
  withTeam: string;
  team: string;
  order: string;
  typing: string;
  type: string;
  optedOut: string;
  send: string;
  voice: string;
  status: Record<string, string>;
  reason: Record<string, string>;
}

export const CHAT_TEXT: Record<"en" | "hinglish" | "hi" | "ta", ChatText> = {
  en: {
    support: "Delivery support", online: "Online", withTeam: "Chatting with our team", team: "Delivery team",
    order: "Order", typing: "typing…", type: "Type a message", optedOut: "You will not receive further messages",
    send: "Send", voice: "Voice",
    status: {
      awaiting_customer: "Waiting for your reply", resolved: "Confirmed", handoff: "Our team will follow up",
      closed: "Chat closed", opted_out: "You have opted out",
    },
    reason: {
      CUSTOMER_NOT_REACHABLE: "Could not reach you", ADDRESS_ISSUE: "Address problem",
      FUTURE_DELIVERY_REQUESTED: "Later delivery requested", CUSTOMER_REFUSED: "Parcel not accepted",
      COD_NOT_READY: "Cash not ready",
    },
  },
  hinglish: {
    support: "Delivery support", online: "Online", withTeam: "Hamari team se baat ho rahi hai", team: "Delivery team",
    order: "Order", typing: "likh rahe hain…", type: "Message likhiye", optedOut: "Ab aapko message nahi aayenge",
    send: "Bhejein", voice: "Voice",
    status: {
      awaiting_customer: "Aapke jawab ka intezaar hai", resolved: "Confirm ho gaya", handoff: "Hamari team sampark karegi",
      closed: "Chat band hai", opted_out: "Aapne messages band kar diye hain",
    },
    reason: {
      CUSTOMER_NOT_REACHABLE: "Aapse contact nahi hua", ADDRESS_ISSUE: "Address mein problem",
      FUTURE_DELIVERY_REQUESTED: "Baad mein delivery", CUSTOMER_REFUSED: "Parcel accept nahi hua",
      COD_NOT_READY: "Cash ready nahi tha",
    },
  },
  hi: {
    support: "डिलीवरी सहायता", online: "ऑनलाइन", withTeam: "हमारी टीम से बातचीत", team: "डिलीवरी टीम",
    order: "ऑर्डर", typing: "लिख रहे हैं…", type: "संदेश लिखें", optedOut: "अब आपको संदेश नहीं मिलेंगे",
    send: "भेजें", voice: "वॉइस",
    status: {
      awaiting_customer: "आपके जवाब का इंतज़ार है", resolved: "पुष्टि हो गई", handoff: "हमारी टीम संपर्क करेगी",
      closed: "चैट बंद है", opted_out: "आपने संदेश बंद कर दिए हैं",
    },
    reason: {
      CUSTOMER_NOT_REACHABLE: "आपसे संपर्क नहीं हुआ", ADDRESS_ISSUE: "पते में समस्या",
      FUTURE_DELIVERY_REQUESTED: "बाद में डिलीवरी", CUSTOMER_REFUSED: "पार्सल स्वीकार नहीं हुआ",
      COD_NOT_READY: "नकद तैयार नहीं था",
    },
  },
  ta: {
    support: "டெலிவரி உதவி", online: "ஆன்லைனில்", withTeam: "எங்கள் குழுவுடன் உரையாடல்", team: "டெலிவரி குழு",
    order: "ஆர்டர்", typing: "தட்டச்சு செய்கிறோம்…", type: "செய்தியைத் தட்டச்சு செய்யவும்", optedOut: "இனி உங்களுக்குச் செய்திகள் வராது",
    send: "அனுப்பு", voice: "குரல்",
    status: {
      awaiting_customer: "உங்கள் பதிலுக்காகக் காத்திருக்கிறோம்", resolved: "உறுதி செய்யப்பட்டது", handoff: "எங்கள் குழு தொடர்பு கொள்ளும்",
      closed: "உரையாடல் முடிந்தது", opted_out: "செய்திகளை நிறுத்திவிட்டீர்கள்",
    },
    reason: {
      CUSTOMER_NOT_REACHABLE: "தொடர்பு கொள்ள முடியவில்லை", ADDRESS_ISSUE: "முகவரியில் சிக்கல்",
      FUTURE_DELIVERY_REQUESTED: "பிறகு டெலிவரி", CUSTOMER_REFUSED: "பார்சல் பெறப்படவில்லை",
      COD_NOT_READY: "பணம் தயாராக இல்லை",
    },
  },
};
