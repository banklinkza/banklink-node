"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/verifyRules.ts
var verifyRules_exports = {};
__export(verifyRules_exports, {
  evaluateRental: () => evaluateRental
});
module.exports = __toCommonJS(verifyRules_exports);

// node_modules/@banklink/facts/knowledge/merchants.ts
var KNOWLEDGE_VERSION = "2026.12.3";
var slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function m(name, industry, category, confidence, aliases, o = {}) {
  return {
    id: slug(name),
    name,
    industry,
    category,
    confidence,
    aliases,
    subcategory: o.sub ?? null,
    ambiguousAliases: o.ambiguousAliases ?? [],
    shortNames: o.shortNames ?? [],
    exceptions: o.exceptions ?? [],
    lender: o.lender ?? false,
    oftenBusiness: o.oftenBusiness ?? false,
    evidence: o.evidence ?? "public_knowledge"
  };
}
var STORE_ACCOUNT = {
  when: /\b(CARD|ACCOUNT|ACC|A\/C)\s+(RE)?PAYMENT\b|\bDEBIT ORDER\b.*\b(CARD|ACCOUNT|ACC|A\/C)\b|\b(STORE|CREDIT) (CARD|ACCOUNT)\b|\bFIN(ANCIAL)? SERV/,
  category: "debt_repayment",
  subcategory: "store_account",
  confidence: "high",
  reason: "the wording is a store account payment, not a purchase"
};
var BANK_LOANS = [
  { when: /\bHOME ?LOAN|\bBOND\b/, category: "debt_repayment", subcategory: "home_loan", confidence: "high", reason: "bank name with home loan wording" },
  { when: /\bVEHICLE|\bVAF\b|\bCAR FINANCE/, category: "debt_repayment", subcategory: "vehicle_finance", confidence: "high", reason: "bank name with vehicle finance wording" },
  { when: /\bLOANS?\b|\bCREDIT FACILITY\b/, category: "debt_repayment", subcategory: "personal_loan", confidence: "high", reason: "bank name with loan wording" },
  { when: /\bCREDIT CARD\b|\bCARD (RE)?PAYMENT\b/, category: "debt_repayment", subcategory: "credit_card", confidence: "medium", reason: "bank name with card payment wording" }
];
var bank = (name, aliases) => m(name, "Bank", null, "low", aliases, { exceptions: BANK_LOANS, lender: true });
var lender = (name, aliases, sub = "personal_loan", ambiguousAliases = []) => m(name, "Credit provider", "debt_repayment", "high", aliases, { sub, lender: true, ambiguousAliases });
var storeCredit = { exceptions: [STORE_ACCOUNT], lender: true };
var insurerMixed = (name, aliases) => m(name, "Insurance and investments", "insurance", "medium", aliases, {
  exceptions: [
    { when: /\b(RA|RETIREMENT|ANNUITY|PRESERVATION)\b/, category: "retirement", confidence: "medium", reason: "insurer name with retirement wording" },
    { when: /\b(INVEST\w*|UNIT TRUST|SAVINGS?)\b/, category: "savings_investment", confidence: "medium", reason: "insurer name with investment wording" },
    { when: /\bLOANS?\b|\bFINANCE\b/, category: "debt_repayment", subcategory: "personal_loan", confidence: "high", reason: "insurer name with loan wording" },
    { when: /\b(LIFE|FUNERAL|COVER|POLICY|INSURE|INS)\b/, category: "insurance", subcategory: "life_cover", confidence: "high", reason: "insurer name with cover wording" }
  ],
  lender: false
});
function each(industry, category, confidence, sub, companies, o = {}) {
  return Object.entries(companies).map(([name, aliases]) => m(name, industry, category, confidence, aliases, { ...o, ...sub ? { sub } : {} }));
}
var retirementWording = (name, aliases) => m(name, "Investments", "savings_investment", "medium", aliases, {
  exceptions: [{ when: /\b(RA|RETIREMENT|ANNUITY|PRESERVATION|SKELETON)\b/, category: "retirement", confidence: "medium", reason: "investment provider with retirement wording" }]
});
var MERCHANTS = [
  // ── Supermarkets and food ────────────────────────────────────────────────
  m("Checkers", "Supermarket", "groceries", "high", ["CHECKERS", "CHECKERS HYPER", "CHECKERS FOODS", "CHECKERS SIXTY60", "SIXTY60", "CHECKERS SIXTY 60"], { sub: "supermarket" }),
  m("Checkers LiquorShop", "Liquor retail", "shopping", "high", ["CHECKERS LIQUOR", "CHECKERS LIQUORSHOP", "SHOPRITE LIQUOR", "LIQUORSHOP"], { sub: "liquor" }),
  m("Pick n Pay", "Supermarket", "groceries", "high", ["PICK N PAY", "PICKNPAY", "PICK AND PAY", "PICK N PAY HYPER", "PNP", "PNP FAM", "PNP CRP", "PNP EXPRESS", "PNP ASAP"], { sub: "supermarket", evidence: "observed_pattern" }),
  m("Pick n Pay Liquor", "Liquor retail", "shopping", "high", ["PNP LIQUOR", "PICK N PAY LIQUOR", "PNP LIQ"], { sub: "liquor" }),
  m("Pick n Pay Clothing", "Clothing retail", "shopping", "high", ["PNP CLOTHING", "PICK N PAY CLOTHING"], { sub: "clothing" }),
  m("Boxer", "Supermarket", "groceries", "high", ["BOXER SUPERSTORE", "BOXER SUPERSTORES", "BOXER STORES"], { sub: "supermarket", ambiguousAliases: ["BOXER"] }),
  m("SPAR", "Supermarket", "groceries", "high", ["SUPERSPAR", "KWIKSPAR", "SPAR", "SPAR2U"], { sub: "supermarket" }),
  m("Woolworths Food", "Supermarket", "groceries", "high", ["WOOLWORTHS FOOD", "WOOLIES FOOD", "WW FOOD", "WOOLWORTHS FOODS", "WOOLIES DASH"], { sub: "supermarket", exceptions: [STORE_ACCOUNT] }),
  m("OK Foods", "Supermarket", "groceries", "high", ["OK FOODS", "OK MINIMARK", "OK GROCER"], { sub: "supermarket" }),
  m("Choppies", "Supermarket", "groceries", "high", ["CHOPPIES"], { sub: "supermarket" }),
  m("Cambridge Food", "Supermarket", "groceries", "high", ["CAMBRIDGE FOOD"], { sub: "supermarket" }),
  // ── Restaurants and delivery ─────────────────────────────────────────────
  m("Uber Eats", "Food delivery", "eating_out", "high", ["UBER EATS", "UBEREATS"], { sub: "delivery" }),
  m("Mr D", "Food delivery", "eating_out", "high", ["MR D FOOD", "MRD FOOD", "MR DELIVERY", "MRDFOOD", "MR D"], { sub: "delivery" }),
  m("Bolt Food", "Food delivery", "eating_out", "high", ["BOLT FOOD"], { sub: "delivery" }),
  m("KFC", "Fast food", "eating_out", "high", ["KFC"], { evidence: "observed_pattern" }),
  m("Nando's", "Fast food", "eating_out", "high", ["NANDOS", "NANDO S"]),
  m("Steers", "Fast food", "eating_out", "high", ["STEERS"]),
  m("Wimpy", "Restaurant", "eating_out", "high", ["WIMPY"]),
  m("Debonairs Pizza", "Fast food", "eating_out", "high", ["DEBONAIRS", "DEBONAIRS PIZZA"]),
  m("Fishaways", "Fast food", "eating_out", "high", ["FISHAWAYS"]),
  m("Roman's Pizza", "Fast food", "eating_out", "high", ["ROMANS PIZZA", "ROMAN S PIZZA"]),
  m("Chicken Licken", "Fast food", "eating_out", "high", ["CHICKEN LICKEN"]),
  m("Burger King", "Fast food", "eating_out", "high", ["BURGER KING"]),
  m("Hungry Lion", "Fast food", "eating_out", "high", ["HUNGRY LION"]),
  m("Galito's", "Fast food", "eating_out", "high", ["GALITOS", "GALITO S"]),
  m("Pizza Hut", "Fast food", "eating_out", "high", ["PIZZA HUT"]),
  m("Pizza Perfect", "Fast food", "eating_out", "high", ["PIZZA PERFECT"]),
  m("Andiccio24", "Restaurant", "eating_out", "high", ["ANDICCIO24", "ANDICCIO"]),
  m("RocoMamas", "Restaurant", "eating_out", "high", ["ROCOMAMAS"]),
  m("Simply Asia", "Restaurant", "eating_out", "high", ["SIMPLY ASIA"]),
  m("Spur", "Restaurant", "eating_out", "high", ["SPUR STEAK", "SPUR STEAK RANCH"], { ambiguousAliases: ["SPUR"] }),
  m("Panarottis", "Restaurant", "eating_out", "high", ["PANAROTTIS"]),
  m("John Dory's", "Restaurant", "eating_out", "high", ["JOHN DORYS", "JOHN DORY S"]),
  m("Ocean Basket", "Restaurant", "eating_out", "high", ["OCEAN BASKET"]),
  m("Mugg & Bean", "Restaurant", "eating_out", "high", ["MUGG AND BEAN", "MUGG BEAN", "MUGG N BEAN"]),
  m("Vida e Caff\xE8", "Coffee shop", "eating_out", "high", ["VIDA E CAFFE", "VIDA E CAFE", "VIDA E"]),
  m("Starbucks", "Coffee shop", "eating_out", "high", ["STARBUCKS"]),
  m("Seattle Coffee Company", "Coffee shop", "eating_out", "high", ["SEATTLE COFFEE"]),
  m("Bootlegger Coffee", "Coffee shop", "eating_out", "high", ["BOOTLEGGER COFFEE"]),
  m("Krispy Kreme", "Bakery", "eating_out", "high", ["KRISPY KREME"]),
  m("PAUL", "Restaurant", "eating_out", "high", ["PAUL BAKERY", "PAUL RESTAURANT"]),
  m("Pedros", "Fast food", "eating_out", "high", ["PEDROS CHICKEN", "PEDROS FLAME GRILLED"], { ambiguousAliases: ["PEDROS"], evidence: "observed_pattern" }),
  m("Tashas", "Restaurant", "eating_out", "high", [], { ambiguousAliases: ["TASHAS"] }),
  // ── Fuel and transport ───────────────────────────────────────────────────
  m("Engen", "Fuel station", "fuel_transport", "medium", ["ENGEN", "ENGEN QUICKSHOP"], { sub: "fuel_station" }),
  m("Shell", "Fuel station", "fuel_transport", "medium", ["SHELL SELECT", "SHELL"], { sub: "fuel_station", evidence: "observed_pattern" }),
  m("bp", "Fuel station", "fuel_transport", "medium", ["BP", "BP EXPRESS"], { sub: "fuel_station" }),
  m("Sasol", "Fuel station", "fuel_transport", "medium", ["SASOL", "SASOL DELIGHT"], { sub: "fuel_station" }),
  m("Astron Energy", "Fuel station", "fuel_transport", "medium", ["ASTRON ENERGY", "CALTEX"], { sub: "fuel_station", ambiguousAliases: ["ASTRON"] }),
  m("TotalEnergies", "Fuel station", "fuel_transport", "medium", ["TOTALENERGIES", "TOTAL ENERGIES", "TOTAL SERVICE STATION", "BONJOUR TOTAL"], { sub: "fuel_station", ambiguousAliases: ["TOTAL"] }),
  m("Uber", "Ride hailing", "fuel_transport", "high", ["UBER TRIP", "UBER"], { sub: "ride_hailing" }),
  m("Bolt", "Ride hailing", "fuel_transport", "high", ["BOLT EU", "BOLT OPERATIONS", "BOLT RIDE"], { sub: "ride_hailing", ambiguousAliases: ["BOLT"] }),
  m("inDrive", "Ride hailing", "fuel_transport", "high", ["INDRIVE", "INDRIVER"], { sub: "ride_hailing" }),
  m("Gautrain", "Public transport", "fuel_transport", "high", ["GAUTRAIN"], { sub: "public_transport" }),
  m("MyCiTi", "Public transport", "fuel_transport", "high", ["MYCITI"], { sub: "public_transport" }),
  m("Supa Quick", "Vehicle services", "fuel_transport", "high", ["SUPA QUICK", "SUPAQUICK"], { sub: "vehicle_maintenance" }),
  m("Tiger Wheel & Tyre", "Vehicle services", "fuel_transport", "high", ["TIGER WHEEL"], { sub: "vehicle_maintenance" }),
  m("Midas", "Vehicle parts", "fuel_transport", "high", [], { sub: "vehicle_maintenance", ambiguousAliases: ["MIDAS"] }),
  m("AutoZone", "Vehicle parts", "fuel_transport", "high", ["AUTOZONE"], { sub: "vehicle_maintenance" }),
  // ── Travel ───────────────────────────────────────────────────────────────
  m("FlySafair", "Airline", "travel", "high", ["FLYSAFAIR", "FLY SAFAIR", "SAFAIR OPERATIONS"], { oftenBusiness: true, evidence: "observed_pattern" }),
  m("LIFT", "Airline", "travel", "high", ["LIFT AIRLINE", "GLOBAL AIRWAYS"], { oftenBusiness: true }),
  m("Airlink", "Airline", "travel", "high", ["AIRLINK"], { oftenBusiness: true }),
  m("South African Airways", "Airline", "travel", "high", ["SOUTH AFRICAN AIRWAYS", "FLYSAA"], { oftenBusiness: true }),
  m("CemAir", "Airline", "travel", "high", ["CEMAIR"], { oftenBusiness: true }),
  m("Booking.com", "Travel booking", "travel", "high", ["BOOKING COM"], { oftenBusiness: true }),
  m("Airbnb", "Travel booking", "travel", "high", ["AIRBNB"], { oftenBusiness: true }),
  m("Travelstart", "Travel booking", "travel", "high", ["TRAVELSTART"], { oftenBusiness: true }),
  m("LekkeSlaap", "Travel booking", "travel", "high", ["LEKKESLAAP"], { oftenBusiness: true }),
  m("Intercape", "Coach travel", "travel", "high", ["INTERCAPE"]),
  m("SANParks", "Parks and leisure", "travel", "high", ["SANPARKS"]),
  // ── Telecoms ─────────────────────────────────────────────────────────────
  m("MTN", "Mobile network", "telecoms", "high", ["MTN", "MTN SP"], { oftenBusiness: true }),
  m("Telkom", "Telecoms", "telecoms", "high", ["TELKOM", "TELKOM MOBILE"], { oftenBusiness: true }),
  m("Cell C", "Mobile network", "telecoms", "high", ["CELL C", "CELLC"], { oftenBusiness: true }),
  m("rain", "Mobile network", "telecoms", "high", ["RAIN NETWORKS", "RAIN MOBILE"], { ambiguousAliases: ["RAIN"] }),
  m("Afrihost", "Internet provider", "telecoms", "high", ["AFRIHOST"], { oftenBusiness: true }),
  m("Webafrica", "Internet provider", "telecoms", "high", ["WEBAFRICA", "WEB AFRICA"]),
  m("Axxess", "Internet provider", "telecoms", "high", ["AXXESS"]),
  m("Cool Ideas", "Internet provider", "telecoms", "high", ["COOL IDEAS"]),
  m("Vox", "Internet provider", "telecoms", "high", ["VOX TELECOM"], { ambiguousAliases: ["VOX"] }),
  m("MWEB", "Internet provider", "telecoms", "high", ["MWEB"]),
  m("Openserve", "Fibre network", "telecoms", "high", ["OPENSERVE"]),
  m("Herotel", "Internet provider", "telecoms", "high", ["HEROTEL"]),
  // ── Utilities ────────────────────────────────────────────────────────────
  m("Eskom", "Electricity", "utilities", "high", ["ESKOM"], { sub: "electricity" }),
  m("City Power", "Electricity", "utilities", "high", ["CITY POWER"], { sub: "electricity" }),
  m("Recharger", "Prepaid meters", "utilities", "high", ["RECHARGER"], { sub: "electricity" }),
  // ── Entertainment, media and gyms ────────────────────────────────────────
  m("Netflix", "Streaming", "entertainment", "high", ["NETFLIX", "NETFLIX COM"], { sub: "streaming" }),
  m("Showmax", "Streaming", "entertainment", "high", ["SHOWMAX"], { sub: "streaming" }),
  m("Spotify", "Streaming", "entertainment", "high", ["SPOTIFY"], { sub: "streaming" }),
  m("DStv", "Pay television", "entertainment", "high", ["DSTV", "MULTICHOICE", "MULTI CHOICE"], { sub: "streaming" }),
  m("YouTube Premium", "Streaming", "entertainment", "high", ["GOOGLE YOUTUBE", "YOUTUBE PREMIUM", "YOUTUBEPREMIUM", "YOUTUBE"], { sub: "streaming" }),
  m("Disney+", "Streaming", "entertainment", "high", ["DISNEY PLUS", "DISNEYPLUS"], { sub: "streaming" }),
  m("Amazon Prime Video", "Streaming", "entertainment", "high", ["PRIME VIDEO", "AMAZON PRIME"], { sub: "streaming" }),
  m("Deezer", "Streaming", "entertainment", "high", ["DEEZER"], { sub: "streaming" }),
  m("Virgin Active", "Gym", "entertainment", "high", ["VIRGIN ACTIVE", "VIRGINACTIVE"], { sub: "gym" }),
  m("Planet Fitness", "Gym", "entertainment", "high", ["PLANET FITNESS"], { sub: "gym" }),
  m("Zone Fitness", "Gym", "entertainment", "high", ["ZONE FITNESS"], { sub: "gym" }),
  m("Ster-Kinekor", "Cinema", "entertainment", "high", ["STER KINEKOR", "STERKINEKOR"], { sub: "cinema" }),
  m("Nu Metro", "Cinema", "entertainment", "high", ["NU METRO", "NUMETRO"], { sub: "cinema" }),
  m("PlayStation", "Games", "entertainment", "high", ["PLAYSTATION", "SONY PLAYSTATION"], { sub: "games" }),
  m("Steam", "Games", "entertainment", "high", ["STEAMGAMES", "STEAM GAMES", "STEAM PURCHASE"], { sub: "games" }),
  m("Xbox", "Games", "entertainment", "high", ["MICROSOFT XBOX", "XBOX"], { sub: "games" }),
  // ── Software and online services ─────────────────────────────────────────
  m("Apple", "App store and devices", "software_services", "medium", ["APPLE COM BILL", "ITUNES COM BILL", "APPLE COM"], { sub: "app_store", oftenBusiness: true }),
  m("Google One", "Cloud storage", "software_services", "high", ["GOOGLE ONE", "GOOGLE STORAGE"], { sub: "subscription", evidence: "observed_pattern" }),
  m("Google Workspace", "Business software", "software_services", "high", ["GOOGLE WORKSPACE", "GOOGLE GSUITE", "GOOGLE GOOGLE WORKSPACE"], { sub: "subscription", oftenBusiness: true }),
  m("Google Ads", "Advertising", "software_services", "high", ["GOOGLE ADS", "GOOGLEADS"], { sub: "advertising", oftenBusiness: true }),
  m("Google Play", "App store", "software_services", "medium", ["GOOGLE PLAY", "GOOGLE PLAY APPS"], { sub: "app_store" }),
  m("Google Cloud", "Cloud hosting", "software_services", "high", ["GOOGLE CLOUD"], { sub: "hosting", oftenBusiness: true }),
  m("Meta Ads", "Advertising", "software_services", "high", ["FACEBK", "FACEBOOK ADS", "META ADS"], { sub: "advertising", oftenBusiness: true }),
  m("Microsoft", "Business software", "software_services", "high", ["MICROSOFT 365", "MSFT", "MICROSOFT"], { sub: "subscription", oftenBusiness: true }),
  m("Adobe", "Business software", "software_services", "high", ["ADOBE"], { sub: "subscription", oftenBusiness: true }),
  m("Canva", "Business software", "software_services", "high", ["CANVA"], { sub: "subscription", oftenBusiness: true }),
  m("OpenAI", "AI software", "software_services", "high", ["OPENAI", "CHATGPT", "CHATGPT SUBSCR"], { sub: "subscription", oftenBusiness: true }),
  m("Anthropic", "AI software", "software_services", "high", ["ANTHROPIC", "CLAUDE AI", "ANTHROPIC CLAUDE SUB"], { sub: "subscription", oftenBusiness: true, evidence: "observed_pattern" }),
  m("X", "Social media subscription", "software_services", "high", ["X CORP", "TWITTER"], { sub: "subscription", oftenBusiness: true, evidence: "observed_pattern" }),
  m("LinkedIn", "Professional network", "software_services", "high", ["LINKEDIN"], { sub: "subscription", oftenBusiness: true }),
  m("GitHub", "Developer tools", "software_services", "high", ["GITHUB"], { sub: "subscription", oftenBusiness: true }),
  m("Amazon Web Services", "Cloud hosting", "software_services", "high", ["AWS EMEA", "AMAZON WEB SERVICES", "AWS"], { sub: "hosting", oftenBusiness: true }),
  m("Hetzner", "Cloud hosting", "software_services", "high", ["HETZNER"], { sub: "hosting", oftenBusiness: true }),
  m("xneelo", "Web hosting", "software_services", "high", ["XNEELO"], { sub: "hosting", oftenBusiness: true }),
  m("GoDaddy", "Domains and hosting", "software_services", "high", ["GODADDY", "DNH GODADDY"], { sub: "hosting", oftenBusiness: true }),
  m("DigitalOcean", "Cloud hosting", "software_services", "high", ["DIGITALOCEAN"], { sub: "hosting", oftenBusiness: true }),
  m("Cloudflare", "Cloud hosting", "software_services", "high", ["CLOUDFLARE"], { sub: "hosting", oftenBusiness: true }),
  m("Vercel", "Cloud hosting", "software_services", "high", ["VERCEL"], { sub: "hosting", oftenBusiness: true }),
  m("Shopify", "E-commerce software", "software_services", "high", ["SHOPIFY"], { sub: "subscription", oftenBusiness: true }),
  m("Xero", "Accounting software", "software_services", "high", ["XERO"], { sub: "subscription", oftenBusiness: true }),
  m("Sage", "Accounting software", "software_services", "high", ["SAGE SOUTH AFRICA", "SAGE ACCOUNTING", "SAGE PASTEL"], { sub: "subscription", oftenBusiness: true }),
  m("Zoom", "Business software", "software_services", "high", ["ZOOM US", "ZOOM COM"], { sub: "subscription", oftenBusiness: true }),
  m("Dropbox", "Cloud storage", "software_services", "high", ["DROPBOX"], { sub: "subscription", oftenBusiness: true }),
  m("Banklink", "Financial data service", "software_services", "high", ["BANKLINK"], { sub: "subscription", oftenBusiness: true, evidence: "observed_pattern" }),
  // ── Retail ───────────────────────────────────────────────────────────────
  m("Takealot", "Online retail", "shopping", "high", ["TAKEALOT", "TAKEALOT COM", "TAKEALO"], { sub: "online", oftenBusiness: true }),
  m("Amazon", "Online retail", "shopping", "medium", ["AMAZON CO ZA", "AMAZON", "AMZN MKTP", "AMZN"], { sub: "online", oftenBusiness: true }),
  m("Temu", "Online retail", "shopping", "high", ["TEMU", "TEMU COM"], { sub: "online" }),
  m("Shein", "Online retail", "shopping", "high", ["SHEIN", "SHEIN COM"], { sub: "online" }),
  m("Superbalist", "Online retail", "shopping", "high", ["SUPERBALIST"], { sub: "online" }),
  m("Bash", "Online retail", "shopping", "high", ["BASH COM", "BASH TFG"], { ...storeCredit, sub: "online" }),
  m("Woolworths", "Department store", "shopping", "medium", ["WOOLWORTHS", "WOOLIES"], { ...storeCredit, sub: "department_store" }),
  m("Mr Price", "Clothing and home", "shopping", "high", ["MR PRICE", "MRP", "MR PRICE SPORT", "MR PRICE HOME", "MRP HOME", "MRP SPORT"], { ...storeCredit, sub: "clothing" }),
  m("Ackermans", "Clothing retail", "shopping", "high", ["ACKERMANS"], { ...storeCredit, sub: "clothing" }),
  m("PEP", "Clothing retail", "shopping", "high", ["PEP STORES", "PEP STORE", "PEP HOME", "PEPSTORES", "PEP CELL"], { ...storeCredit, sub: "clothing", ambiguousAliases: ["PEP"] }),
  m("Edgars", "Department store", "shopping", "medium", ["EDGARS POS", "EDGARS STORE"], { ...storeCredit, sub: "clothing" }),
  m("Edgars account", "Store credit", "debt_repayment", "medium", ["EDGARS", "EDCON"], { sub: "store_account", lender: true }),
  m("Jet", "Clothing retail", "shopping", "high", ["JET STORES"], { ...storeCredit, sub: "clothing", ambiguousAliases: ["JET"] }),
  m("TFG account", "Store credit", "debt_repayment", "medium", ["TFG", "TFG FINANCIAL SERVICES"], { sub: "store_account", lender: true }),
  m("Totalsports", "Sports retail", "shopping", "medium", ["TOTALSPORTS"], { ...storeCredit, sub: "sports" }),
  m("Sportsmans Warehouse", "Sports retail", "shopping", "high", ["SPORTSMANS WAREHOUSE"], { sub: "sports" }),
  m("Decathlon", "Sports retail", "shopping", "high", ["DECATHLON"], { sub: "sports" }),
  m("Zara", "Clothing retail", "shopping", "high", [], { sub: "clothing", ambiguousAliases: ["ZARA"] }),
  m("H&M", "Clothing retail", "shopping", "high", ["H M HENNES"], { sub: "clothing", ambiguousAliases: ["H M"] }),
  m("Cotton On", "Clothing retail", "shopping", "high", ["COTTON ON"], { sub: "clothing" }),
  m("Game", "General retail", "shopping", "high", ["GAME STORES", "GAME STORE"], { sub: "general", ambiguousAliases: ["GAME"] }),
  m("Makro", "Wholesale retail", "shopping", "medium", ["MAKRO"], { sub: "wholesale", oftenBusiness: true }),
  m("Incredible", "Electronics", "shopping", "high", ["INCREDIBLE CONNECTION"], { sub: "electronics", oftenBusiness: true }),
  m("HiFi Corp", "Electronics", "shopping", "high", ["HIFI CORP", "HI FI CORP"], { sub: "electronics" }),
  m("iStore", "Electronics", "shopping", "high", ["ISTORE"], { sub: "electronics", oftenBusiness: true }),
  m("Builders", "Home improvement", "shopping", "high", ["BUILDERS WAREHOUSE", "BUILDERS EXPRESS", "BUILDERS TRADE"], { sub: "home_improvement", ambiguousAliases: ["BUILDERS"] }),
  m("Cashbuild", "Home improvement", "shopping", "high", ["CASHBUILD"], { sub: "home_improvement" }),
  m("Leroy Merlin", "Home improvement", "shopping", "high", ["LEROY MERLIN"], { sub: "home_improvement" }),
  m("@home", "Homeware", "shopping", "medium", ["AT HOME LIVINGSPACE"], { ...storeCredit, sub: "home" }),
  m("Sheet Street", "Homeware", "shopping", "high", ["SHEET STREET"], { ...storeCredit, sub: "home" }),
  m("CNA", "Stationery", "shopping", "high", ["CNA"], { sub: "stationery" }),
  m("PNA", "Stationery", "shopping", "high", ["PNA STATIONERS", "PNA"], { sub: "stationery", oftenBusiness: true }),
  m("Waltons", "Stationery", "shopping", "high", ["WALTONS STATIONERY"], { sub: "stationery", oftenBusiness: true }),
  // ── Health ───────────────────────────────────────────────────────────────
  m("Clicks", "Health and beauty retail", "medical", "medium", ["CLICKS PHARMACY", "CLICKS"], { sub: "pharmacy_retail", exceptions: [{ when: /\bCLICKS PHARMACY\b|\bDISPENSARY\b/, category: "medical", subcategory: "pharmacy", confidence: "medium", reason: "pharmacy counter wording; the basket is not known" }] }),
  m("Dis-Chem", "Health and beauty retail", "medical", "medium", ["DISCHEM", "DIS CHEM"], { sub: "pharmacy_retail" }),
  m("Discovery Health", "Medical scheme", "medical", "high", ["DISCOVERY HEALTH", "DISC HEALTH", "DHMS", "DISCOVERY HEALTH MEDICAL AID"], { sub: "medical_scheme" }),
  m("Bonitas", "Medical scheme", "medical", "high", ["BONITAS"], { sub: "medical_scheme" }),
  m("Momentum Medical Scheme", "Medical scheme", "medical", "high", ["MOMENTUM HEALTH", "MOMENTUM MEDICAL"], { sub: "medical_scheme" }),
  m("Medshield", "Medical scheme", "medical", "high", ["MEDSHIELD"], { sub: "medical_scheme" }),
  m("GEMS", "Medical scheme", "medical", "high", ["GEMS MEDICAL", "GOVT EMPLOYEES MEDICAL"], { sub: "medical_scheme", ambiguousAliases: ["GEMS"] }),
  m("Medihelp", "Medical scheme", "medical", "high", ["MEDIHELP"], { sub: "medical_scheme" }),
  m("Fedhealth", "Medical scheme", "medical", "high", ["FEDHEALTH"], { sub: "medical_scheme" }),
  m("Bestmed", "Medical scheme", "medical", "high", ["BESTMED"], { sub: "medical_scheme" }),
  m("Mediclinic", "Hospital group", "medical", "high", ["MEDICLINIC", "MEDI CLINIC"], { sub: "provider" }),
  m("Life Healthcare", "Hospital group", "medical", "high", ["LIFE HEALTHCARE", "LIFE HOSPITAL"], { sub: "provider" }),
  // ── Insurance ────────────────────────────────────────────────────────────
  m("Discovery Life", "Life insurance", "insurance", "high", ["DISCOVERY LIFE", "DISC LIFE"], { sub: "life_cover" }),
  m("Discovery Insure", "Short-term insurance", "insurance", "high", ["DISCOVERY INSURE", "DISC INSURE"], { sub: "short_term" }),
  m("Discovery Vitality", "Rewards programme", "insurance", "low", ["DISCOVERY VITALITY", "VITALITY"], { sub: "rewards_programme" }),
  m("Discovery Invest", "Investments", "savings_investment", "medium", ["DISCOVERY INVEST", "DISC INVEST"], { exceptions: [{ when: /\b(RA|RETIREMENT)\b/, category: "retirement", confidence: "medium", reason: "investment provider with retirement wording" }] }),
  insurerMixed("Old Mutual", ["OLD MUTUAL", "OLDMUTUAL", "OMUT"]),
  insurerMixed("Sanlam", ["SANLAM", "SANLAM LIFE", "SANLAM SKY"]),
  insurerMixed("Liberty", ["LIBERTY LIFE", "LIBERTY GROUP"]),
  insurerMixed("Momentum", ["MOMENTUM", "MOMENTUM LIFE", "MMI HOLDINGS"]),
  m("Momentum Insure", "Short-term insurance", "insurance", "high", ["MOMENTUM INSURE"], { sub: "short_term", shortNames: ["MOM INSURE"], evidence: "confirmed_by_account_holder" }),
  insurerMixed("Metropolitan", ["METROPOLITAN LIFE", "METROPOLITAN POLICY"]),
  insurerMixed("PPS", ["PPS INSURANCE", "PROFESSIONAL PROVIDENT"]),
  m("OUTsurance", "Short-term insurance", "insurance", "high", ["OUTSURANCE", "OUT SURANCE"], { sub: "short_term" }),
  m("MiWay", "Short-term insurance", "insurance", "high", ["MIWAY"], { sub: "short_term" }),
  m("King Price", "Short-term insurance", "insurance", "high", ["KING PRICE", "KINGPRICE"], { sub: "short_term" }),
  m("Santam", "Short-term insurance", "insurance", "high", ["SANTAM"], { sub: "short_term" }),
  m("Naked", "Short-term insurance", "insurance", "high", ["NAKED INSURANCE"], { sub: "short_term" }),
  m("Pineapple", "Short-term insurance", "insurance", "high", ["PINEAPPLE INSURANCE"], { sub: "short_term" }),
  m("Hollard", "Insurance", "insurance", "high", ["HOLLARD"]),
  m("Client\xE8le", "Life insurance", "insurance", "high", ["CLIENTELE", "CLIENTELE LIFE"], { sub: "life_cover" }),
  m("Assupol", "Funeral cover", "insurance", "high", ["ASSUPOL"], { sub: "funeral" }),
  m("AVBOB", "Funeral cover", "insurance", "high", ["AVBOB"], { sub: "funeral" }),
  m("1Life", "Life insurance", "insurance", "high", ["1LIFE", "1 LIFE"], { sub: "life_cover" }),
  m("BrightRock", "Life insurance", "insurance", "high", ["BRIGHTROCK"], { sub: "life_cover" }),
  // ── Security and home services ───────────────────────────────────────────
  // ── Investments and retirement ───────────────────────────────────────────
  m("10X Investments", "Retirement investments", "retirement", "medium", ["10X INVESTMENTS", "10X RETIREMENT", "10X RA"]),
  retirementWording("Sygnia", ["SYGNIA"]),
  retirementWording("Allan Gray", ["ALLAN GRAY", "ALLANGRAY"]),
  retirementWording("Coronation", ["CORONATION FUND", "CORONATION FUND MANAGERS"]),
  m("Ninety One", "Investments", "savings_investment", "medium", ["NINETY ONE", "NINETYONE"]),
  m("PSG", "Investments", "savings_investment", "low", ["PSG WEALTH", "PSG ASSET"]),
  m("EasyEquities", "Share trading", "savings_investment", "high", ["EASYEQUITIES", "EASY EQUITIES", "PURPLE GROUP"]),
  m("Satrix", "Investments", "savings_investment", "high", ["SATRIXNOW", "SATRIX"]),
  m("Franc", "Investments", "savings_investment", "high", ["FRANC APP", "FRANC INVEST"]),
  m("Stash", "Investments", "savings_investment", "high", ["STASH BY LIBERTY"]),
  m("Luno", "Crypto exchange", "savings_investment", "medium", ["LUNO"], { sub: "crypto" }),
  m("VALR", "Crypto exchange", "savings_investment", "medium", ["VALR"], { sub: "crypto" }),
  // ── Lenders ──────────────────────────────────────────────────────────────
  lender("Wonga", ["WONGA"], "short_term_loan"),
  lender("DirectAxis", ["DIRECTAXIS", "DIRECT AXIS"]),
  lender("African Bank", ["AFRICAN BANK"]),
  lender("WesBank", ["WESBANK"], "vehicle_finance"),
  lender("MFC", ["MFC"], "vehicle_finance"),
  lender("Toyota Financial Services", ["TOYOTA FINANCIAL", "TOYOTA FIN"], "vehicle_finance"),
  lender("Volkswagen Financial Services", ["VOLKSWAGEN FINANCIAL", "VWFS"], "vehicle_finance"),
  lender("BMW Financial Services", ["BMW FINANCIAL", "BMW FINANCE"], "vehicle_finance"),
  lender("RCS", ["RCS", "RCS CARDS", "RCS GROUP"], "store_account"),
  lender("Capfin", ["CAPFIN"]),
  lender("Finchoice", ["FINCHOICE", "FIN CHOICE"]),
  lender("HomeChoice", ["HOMECHOICE", "HOME CHOICE"], "store_account"),
  lender("Finbond", ["FINBOND"]),
  lender("Bayport", ["BAYPORT"]),
  lender("Lime24", ["LIME24", "LIME LOANS"], "short_term_loan"),
  lender("Boodle", ["BOODLE"], "short_term_loan"),
  lender("Atlas Finance", ["ATLAS FINANCE"]),
  lender("FASTA", ["FASTA LOANS"], "short_term_loan", ["FASTA"]),
  lender("SA Home Loans", ["SA HOME LOANS", "SAHL"], "home_loan"),
  lender("Fundi", ["FUNDI CAPITAL", "EDULOAN"], "student_loan"),
  lender("NSFAS", ["NSFAS"], "student_loan"),
  lender("Mobicred", ["MOBICRED"], "store_account"),
  lender("Payflex", ["PAYFLEX"], "buy_now_pay_later"),
  lender("PayJustNow", ["PAYJUSTNOW", "PAY JUST NOW"], "buy_now_pay_later"),
  lender("Happy Pay", ["HAPPYPAY", "HAPPY PAY"], "buy_now_pay_later"),
  lender("Float", ["FLOAT TECHNOLOGIES"], "buy_now_pay_later"),
  lender("Lewis", ["LEWIS STORES", "LEWIS GROUP"], "store_account", ["LEWIS"]),
  lender("OK Furniture", ["OK FURNITURE"], "store_account"),
  lender("Teljoy", ["TELJOY"], "rent_to_own"),
  bank("FNB", ["FNB", "FIRST NATIONAL BANK", "RMB PRIVATE BANK"]),
  bank("Standard Bank", ["STANDARD BANK", "STD BANK", "SBSA"]),
  bank("Nedbank", ["NEDBANK"]),
  bank("Absa", ["ABSA"]),
  bank("Capitec", ["CAPITEC", "CAPITEC BANK"]),
  bank("Discovery Bank", ["DISCOVERY BANK", "DISC BANK"]),
  bank("TymeBank", ["TYMEBANK", "TYME BANK", "GOTYME"]),
  bank("Investec", ["INVESTEC"]),
  bank("Bank Zero", ["BANK ZERO"]),
  // ── Gambling ─────────────────────────────────────────────────────────────
  m("Betway", "Online betting", "gambling", "high", ["BETWAY"]),
  m("Hollywoodbets", "Online betting", "gambling", "high", ["HOLLYWOODBETS", "HOLLYWOOD BETS"]),
  // ── Education ────────────────────────────────────────────────────────────
  m("UNISA", "University", "education", "high", ["UNISA"]),
  // ── Charity ──────────────────────────────────────────────────────────────
  // ── Business services ────────────────────────────────────────────────────
  m("CIPC", "Company registration", "software_services", "medium", ["CIPC"], { sub: "company_registration", oftenBusiness: true }),
  m("PostNet", "Courier and printing", "shopping", "medium", ["POSTNET"], { sub: "courier", oftenBusiness: true }),
  // ── Separate companies sharing an industry ───────────────────────────────
  m("Shoprite", "Supermarket", "groceries", "high", ["SHOPRITE"], {
    sub: "supermarket",
    exceptions: [{ when: /\bMONEY MARKET\b/, category: "uncategorised", confidence: "low", reason: "Shoprite Money Market counters sell transfers and bill payments, not only groceries" }]
  }),
  ...each("Supermarket", "groceries", "high", "supermarket", { Usave: ["USAVE"], "Food Lover's Market": ["FOOD LOVERS", "FOOD LOVER S", "FOODLOVERS", "FRUIT AND VEG CITY", "FRUIT VEG CITY"], FreshStop: ["FRESHSTOP"] }),
  m("TOPS at SPAR", "Liquor retail", "shopping", "high", ["TOPS AT SPAR", "SPAR TOPS", "TOPS SPAR"], { sub: "liquor" }),
  m("McDonald's", "Fast food", "eating_out", "high", ["MCDONALDS", "MCDONALD S", "MC DONALDS"], { ambiguousAliases: ["MCD"] }),
  ...each("Toll roads", "fuel_transport", "high", "tolls", { SANRAL: ["SANRAL"], Bakwena: ["BAKWENA"], "TRAC N4": ["TRAC N4"], "N3 Toll Concession": ["N3TC"] }),
  ...each("Parking", "fuel_transport", "high", "parking", { Admyt: ["ADMYT"], KaPa: ["KAPARKING"] }),
  m("Vodacom", "Mobile network", "telecoms", "high", ["VODACOM", "VODACOM CONTRACT"], { oftenBusiness: true }),
  m("Vumatel", "Fibre network", "telecoms", "high", ["VUMATEL"]),
  ...each("Water", "utilities", "high", "water", { "Johannesburg Water": ["JOHANNESBURG WATER", "JHB WATER"], "Rand Water": ["RAND WATER"] }),
  ...each("Tickets", "entertainment", "high", "events", { Computicket: ["COMPUTICKET"], Ticketpro: ["TICKETPRO"], Ticketmaster: ["TICKETMASTER"], Webtickets: ["WEBTICKETS"], Howler: ["HOWLER"], Quicket: ["QUICKET"] }),
  ...each("Clothing retail", "shopping", "medium", "clothing", { Truworths: ["TRUWORTHS"], YDE: ["YDE"], Foschini: ["FOSCHINI"], Markham: ["MARKHAM"], Exact: ["EXACT STORES"], Sportscene: ["SPORTSCENE"] }, storeCredit),
  ...each("Outdoor and clothing retail", "shopping", "high", "clothing", { "Cape Union Mart": ["CAPE UNION MART"], "Old Khaki": ["OLD KHAKI"], Poetry: ["POETRY STORES"] }),
  ...each("Electronics", "shopping", "high", "electronics", { Evetech: ["EVETECH"], Wootware: ["WOOTWARE"] }, { oftenBusiness: true }),
  ...each("Home improvement", "shopping", "high", "home_improvement", { BUCO: ["BUCO"], "Build it": ["BUILD IT"] }),
  ...each("Furniture and homeware", "shopping", "high", "home", { Coricraft: ["CORICRAFT"], "Dial-a-Bed": ["DIAL A BED"], Volpes: ["VOLPES"] }),
  ...each("Books", "shopping", "high", "books", { "Exclusive Books": ["EXCLUSIVE BOOKS"], "Bargain Books": ["BARGAIN BOOKS"] }),
  ...each("Children", "shopping", "high", "children", { "Toys R Us": ["TOYS R US"], "Babies R Us": ["BABIES R US"], "Toy Kingdom": ["TOY KINGDOM"], "Baby City": ["BABY CITY"] }),
  ...each("Pet supplies", "shopping", "high", "pets", { Petworld: ["PETWORLD"], "Absolute Pets": ["ABSOLUTE PETS"], "Pet Heaven": ["PET HEAVEN"], "Petshop Science": ["PETSHOP SCIENCE"] }),
  ...each("General retail", "shopping", "high", "general", { "The Crazy Store": ["THE CRAZY STORE", "CRAZY STORE"], "Crazy Plastics": ["CRAZY PLASTICS"], "West Pack Lifestyle": ["WEST PACK"] }),
  ...each("Pharmacy", "medical", "medium", "pharmacy", { "Alpha Pharm": ["ALPHA PHARM"], MediRite: ["MEDIRITE"], "Link Pharmacy": ["LINK PHARMACY"] }),
  ...each("Medical scheme", "medical", "high", "medical_scheme", { KeyHealth: ["KEYHEALTH"], POLMED: ["POLMED"], Bankmed: ["BANKMED"], Profmed: ["PROFMED"], CAMAF: ["CAMAF"], "Sizwe Hosmed": ["SIZWE HOSMED"] }),
  ...each("Medical gap cover", "insurance", "high", "gap_cover", { Turnberry: ["TURNBERRY GAP"], Stratum: ["STRATUM BENEFITS"], Sirago: ["SIRAGO"], Ambledown: ["AMBLEDOWN"], Zestlife: ["ZESTLIFE"] }),
  ...each("Medical provider", "medical", "high", "provider", { Netcare: ["NETCARE"], Medicross: ["MEDICROSS"], Lancet: ["LANCET LAB", "LANCET LABORATORIES"], Ampath: ["AMPATH"], PathCare: ["PATHCARE"], "Spec-Savers": ["SPEC SAVERS", "SPECSAVERS"], "Torga Optical": ["TORGA OPTICAL"], Execuspecs: ["EXECUSPECS"] }),
  ...each("Short-term insurance", "insurance", "high", "short_term", { "Auto & General": ["AUTO AND GENERAL", "AUTO GENERAL"], "Budget Insurance": ["BUDGET INSURANCE"], "1st for Women": ["FIRST FOR WOMEN", "1ST FOR WOMEN"], "Dial Direct": ["DIAL DIRECT", "DIALDIRECT"], Virseker: ["VIRSEKER"] }),
  ...each("Funeral cover", "insurance", "high", "funeral", { Doves: ["DOVES FUNERAL"], "B3 Funerals": ["B3 FUNERAL"], "Martin's Funerals": ["MARTINS FUNERAL"] }),
  ...each("Vehicle tracking", "insurance", "medium", "vehicle_tracking", { Cartrack: ["CARTRACK"], Netstar: ["NETSTAR"], Tracker: ["TRACKER CONNECT"], Beame: ["BEAME"] }, { oftenBusiness: true }),
  ...each("Security", "rent_housing", "medium", "home_security", { "Fidelity ADT": ["FIDELITY ADT", "ADT SECURITY"], Chubb: ["CHUBB"], "Blue Security": ["BLUE SECURITY"], "Beagle Watch": ["BEAGLE WATCH"], "CSS Tactical": ["CSS TACTICAL"] }),
  m("PayProp", "Rental payments", "rent_housing", "high", ["PAYPROP", "PAY PROP"], { sub: "rent" }),
  lender("Old Mutual Finance", ["OLD MUTUAL FINANCE", "OMF LOAN"]),
  lender("Izwe Loans", ["IZWE LOANS"]),
  lender("Letsatsi Finance", ["LETSATSI FINANCE"]),
  lender("Russells", ["RUSSELLS"], "store_account"),
  lender("Bradlows", ["BRADLOWS"], "store_account"),
  lender("Rochester", ["ROCHESTER FURNITURE"], "store_account"),
  ...each("Online betting", "gambling", "high", null, { Sportingbet: ["SPORTINGBET"], Supabets: ["SUPABETS"], "World Sports Betting": ["WORLD SPORTS BETTING"], LottoStar: ["LOTTOSTAR"], GBets: ["GBETS"], Playabets: ["PLAYABETS"], Easybet: ["EASYBET"], "10bet": ["10BET"], YesPlay: ["YESPLAY"], "playTSOGO": ["PLAYTSOGO"], SunBet: ["SUNBET"] }),
  ...each("National lottery", "gambling", "high", null, { Ithuba: ["ITHUBA", "NATIONAL LOTTERY"], Sizekhaya: ["SIZEKHAYA"] }),
  ...each("Casino", "gambling", "medium", null, { Montecasino: ["MONTECASINO"], "Gold Reef City": ["GOLD REEF CITY"], "Emperors Palace": ["EMPERORS PALACE"], GrandWest: ["GRANDWEST"] }),
  ...each("Education provider", "education", "high", null, { "Varsity College": ["VARSITY COLLEGE"], "Rosebank College": ["ROSEBANK COLLEGE"], Milpark: ["MILPARK"], Regenesys: ["REGENESYS"], MANCOSA: ["MANCOSA"], Damelin: ["DAMELIN"], "Boston City Campus": ["BOSTON CITY CAMPUS"], Eduvos: ["EDUVOS"], Curro: ["CURRO"], "SPARK Schools": ["SPARK SCHOOLS"], ADvTECH: ["ADVTECH"], "Crawford Schools": ["CRAWFORD SCHOOLS"] }),
  ...each("Online courses", "education", "high", "online_course", { Udemy: ["UDEMY"], Coursera: ["COURSERA"], GetSmarter: ["GETSMARTER"] }, { oftenBusiness: true }),
  ...each("Charity", "donations", "medium", "charity", { "Gift of the Givers": ["GIFT OF THE GIVERS"], "SOS Children's Villages": ["SOS CHILDREN"], "Doctors Without Borders": ["DOCTORS WITHOUT BORDERS"], SPCA: ["SPCA"], "Save the Children": ["SAVE THE CHILDREN"], UNICEF: ["UNICEF"], "WWF South Africa": ["WWF SOUTH AFRICA"], "Red Cross": ["RED CROSS"], "Reach for a Dream": ["REACH FOR A DREAM"], "CHOC Foundation": ["CHOC FOUNDATION"] }),
  ...each("Courier", "shopping", "medium", "courier", { "The Courier Guy": ["THE COURIER GUY", "COURIER GUY"], PUDO: ["PUDO"], Aramex: ["ARAMEX"], Fastway: ["FASTWAY"], RAM: ["RAM HAND TO HAND"], Pargo: ["PARGO"], DHL: ["DHL"] }, { oftenBusiness: true })
];

// node_modules/@banklink/facts/descriptor.ts
var CHANNEL_PREFIXES = [
  { re: /^(?:NAEDO|NAEDOS|EDO|AEDO|DEBICHECK|DEBI CHECK)(?: (?:DEBIT ORDER|DEBIT|TRACKING|COLLECTION))?\b/, channel: "debit_order" },
  { re: /^(?:(?:INTERNAL|EXTERNAL|REGISTERED) )?DEBIT ORDERS?(?: (?:TO|PAYMENT))?\b/, channel: "debit_order" },
  { re: /^(?:MAGTAPE|ACB) DEBIT\b/, channel: "debit_order" },
  { re: /^(?:SERVICE AGREEMENT|INSURANCE PREMIUM|LOAN REPAYMENT DEBIT)\b/, channel: "debit_order" },
  { re: /^(?:POS|CARD|CHEQUE CARD|CHQ CARD|DEBIT CARD|CREDIT CARD|ONLINE|INTERNATIONAL|FOREIGN|TAP|VIRTUAL CARD|LOCAL)(?: CARD)? (?:PURCHASE|PURCH|PUR|TRANSACTION)\b/, channel: "card" },
  { re: /^(?:PURCHASE|PURCH|C\*|POS)(?=[ :*-]|$)/, channel: "card" },
  { re: /^(?:PAYSHAP|RTC|RTP|REAL TIME) (?:PAYMENT |PMT |TRANSFER )?(?:TO|FROM)\b/, channel: "account_payment" },
  { re: /^(?:FNB APP|IB|INTERNET|ONLINE|DIGITAL|CELLPHONE|MOBILE|BANKING APP|APP|USSD|IMMEDIATE|INSTANT|EXTERNAL|ABSA|NEDBANK APP|CASHFOCUS) (?:PAYMENT|PMT|PAY)(?: (?:TO|FROM))?\b/, channel: "account_payment" },
  { re: /^(?:SEND|SEND MONEY|SEND CASH|EFT PAYMENT|EFT DEBIT|PAYMENT|BENEFICIARY PAYMENT)(?: TO)?\b(?! ?(?:GATEWAY|RECEIVED))/, channel: "account_payment" },
  { re: /^(?:MAGTAPE|ACB|EFT|BULK|BANSERV|CASHFOCUS) CREDIT\b|^(?:PAYMENT RECEIVED|CREDIT TRANSFER)(?: FROM)?\b/, channel: "credit_transfer" },
  { re: /^(?:FNB APP|IB|INTERNET|APP|DIGITAL|ONLINE)? ?TRANSFER (?:TO|FROM)\b/, channel: "unknown" },
  { re: /^(?:PREPAID|1SA)\b/, channel: "prepaid" },
  { re: /^(?:ATM|CASH|CARDLESS|EWALLET|INSTANT MONEY)\b/, channel: "cash" }
];
var PROCESSORS = [
  { name: "Yoco", re: /^(?:C ?\* ?)?YOCO\b ?[*-]?|^YOC ?\*/ },
  { name: "iKhokha", re: /^(?:IKHOKHA|IK) ?\*|^IKHOKHA\b/ },
  { name: "SnapScan", re: /^SNAPSCAN\b ?[*-]?/ },
  { name: "Zapper", re: /^ZAPPER\b ?[*-]?/ },
  { name: "PayFast", re: /^PAYFAST\b ?[*-]?|^PF ?\*/ },
  { name: "PayGate", re: /^PAYGATE\b ?[*-]?|^DPO ?\*/ },
  { name: "Peach Payments", re: /^PEACH(?: PAYMENTS?)? ?\*|^PEACH PAYMENTS?\b/ },
  { name: "Ozow", re: /^OZOW\b ?[*-]?/ },
  { name: "Stitch", re: /^STITCH ?\*/ },
  { name: "Paystack", re: /^PAYSTACK\b ?[*-]?/ },
  { name: "Netcash", re: /^NETCASH\b ?[*-]?/ },
  { name: "PayPal", re: /^PAYPAL\b ?[*-]?|^PP ?\*/ },
  { name: "Stripe", re: /^STRIPE\b ?[*-]?/ },
  { name: "SumUp", re: /^SUMUP ?[*-]?/ },
  { name: "Square", re: /^SQ ?\*/ },
  { name: "Paddle", re: /^PADDLE(?:\.NET)? ?\*/ }
];
var CARD_MASK = /\b\d{4,6}\*+\d{2,4}\b|\*{2,}\d{2,4}\b/g;
var MONTH = "(?:JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUNE?|JULY?|AUG(?:UST)?|SEPT?(?:EMBER)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)";
var DATE_LIKE = new RegExp(
  String.raw`\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b|\b\d{1,2} ?${MONTH}(?: ?\d{2,4})?\b|\b${MONTH} ?\d{4}\b`,
  "g"
);
var GLUED_REF = /\b([A-Z]{5,})\d{5,}\b/g;
var LONG_REF = /\b(?=[A-Z0-9]*\d{3})[A-Z0-9]{6,}\b/g;
var COUNTRY_TAIL = /[ .]?(?:\bZAF?|\bUS|\bGB|\bIE|\bNL|\bLU)$/;
var NOISE = /* @__PURE__ */ new Set(["REF", "REFERENCE", "INV", "NO", "NR", "PTY", "LTD", "THE", "SA", "ZA"]);
function keyOf(payee) {
  const words = payee.split(/[^A-Z0-9]+/).filter((w) => w && (w.match(/\d/g)?.length ?? 0) < 2).map((w) => w.replace(/\d/g, "")).filter((w) => w.length >= 2 && !NOISE.has(w));
  while (words.length > 1 && words[words.length - 1].length >= 5 && !/[AEIOUY]/.test(words[words.length - 1])) words.pop();
  return words.join(" ");
}
var SHORT_NAME_LENGTH = 10;
var JOINED_REF = /^[A-Z]{0,4}\d{5,}(?![A-Z]{3})/;
function splitShortName(rest) {
  const name = rest.slice(0, SHORT_NAME_LENGTH);
  if (name.length < SHORT_NAME_LENGTH || !/^[A-Z][A-Z &.-]*[A-Z]$/.test(name)) return null;
  return JOINED_REF.test(rest.slice(SHORT_NAME_LENGTH)) ? name : null;
}
function parseDescriptor(description) {
  const text = description.toUpperCase().replace(/[\s_]+/g, " ").trim();
  let rest = text;
  let channel = "unknown";
  if (/\d{4,6}\*+\d{2,4}/.test(text)) channel = "card";
  for (const p of CHANNEL_PREFIXES) {
    const m2 = p.re.exec(rest);
    if (!m2 || m2[0] === "") continue;
    if (p.channel !== "cash" && p.channel !== "prepaid") rest = rest.slice(m2[0].length);
    if (p.channel !== "unknown") channel = p.channel;
    break;
  }
  rest = rest.replace(/^[\s:*-]+/, "");
  let processor = null;
  for (const p of PROCESSORS) {
    const m2 = p.re.exec(rest);
    if (!m2) continue;
    processor = p.name;
    rest = rest.slice(m2[0].length).replace(/^[\s:*-]+/, "");
    break;
  }
  const systemText = !processor && (channel === "unknown" || channel === "debit_order" || channel === "credit_transfer");
  const shortName = systemText ? splitShortName(rest) : null;
  const payee = rest.replace(CARD_MASK, " ").replace(DATE_LIKE, " ").replace(GLUED_REF, "$1 ").replace(LONG_REF, " ").replace(/\b\d{5,}\b/g, " ").replace(/\s+/g, " ").trim().replace(COUNTRY_TAIL, "").trim();
  let key = keyOf(shortName ?? payee);
  if (!key && /^\d{4,8}$/.test(rest)) key = rest;
  return { text, channel, processor, shortName, payee, key };
}

// node_modules/@banklink/facts/util.ts
var cache = /* @__PURE__ */ new WeakMap();
function descriptorOf(t) {
  let d = cache.get(t);
  if (!d) cache.set(t, d = parseDescriptor(t.description));
  return d;
}
function toCents(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) {
    throw new Error(`Cannot convert ${String(n)} to cents: not a finite number`);
  }
  const scaled = Number((Math.abs(n) * 100).toPrecision(12));
  const cents = Math.round(scaled);
  return n < 0 && cents !== 0 ? -cents : cents;
}
var dayNum = (d) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 864e5;
var sum = (xs) => xs.reduce((a, b) => a + b, 0);
var RANK = { low: 0, medium: 1, high: 2 };
function lowestConfidence(list2) {
  let out = "high";
  for (const c of list2) if (RANK[c] < RANK[out]) out = c;
  return out;
}

// node_modules/@banklink/facts/facts/balances.ts
function possibleEnds(rows) {
  const left = /* @__PURE__ */ new Map();
  const touching = /* @__PURE__ */ new Map();
  const step = (at, times, other) => {
    left.set(at, (left.get(at) ?? 0) + times);
    const there = touching.get(at);
    if (there) there.push(other);
    else touching.set(at, [other]);
  };
  for (const r of rows) {
    if (r.balance === null) return null;
    const before = r.balance - r.cents;
    step(before, 1, r.balance);
    step(r.balance, -1, before);
  }
  const reached = /* @__PURE__ */ new Set();
  const waiting = [rows[0].balance];
  while (waiting.length > 0) {
    const at = waiting.pop();
    if (reached.has(at)) continue;
    reached.add(at);
    waiting.push(...touching.get(at));
  }
  if (reached.size < left.size) return /* @__PURE__ */ new Map();
  const uneven = [...left].filter(([, n]) => n !== 0);
  if (uneven.length === 0) return new Map([...left.keys()].map((b) => [b, b]));
  const start = uneven.find(([, n]) => n === 1);
  const end = uneven.find(([, n]) => n === -1);
  return uneven.length === 2 && start && end ? /* @__PURE__ */ new Map([[start[0], end[0]]]) : /* @__PURE__ */ new Map();
}
function endOfDay(all, from, to) {
  const rows = all.filter((r) => r.posted <= to).sort((a, b) => a.posted - b.posted || a.place - b.place);
  const days = [];
  for (const r of rows) {
    if (days.at(-1)?.day !== r.posted) days.push({ day: r.posted, rows: [], ends: null });
    days.at(-1).rows.push(r);
  }
  for (const d of days) d.ends = possibleEnds(d.rows);
  const cut = /* @__PURE__ */ new Set();
  for (let i = 1; i < days.length; i++) {
    const [before, day] = [days[i - 1].ends, days[i].ends];
    if (!before?.size || !day?.size) continue;
    const ended = new Set(before.values());
    const fits = new Map([...day].filter(([start]) => ended.has(start)));
    if (fits.size > 0) days[i].ends = fits;
    else cut.add(i);
  }
  for (let i = days.length - 2; i >= 0; i--) {
    const [day, next] = [days[i].ends, days[i + 1].ends];
    if (day?.size && next?.size && !cut.has(i + 1)) days[i].ends = new Map([...day].filter(([, end]) => next.has(end)));
  }
  const only = (i) => {
    const ends = days[i]?.ends;
    return ends?.size === 1 ? [...ends][0] : null;
  };
  const oldestFirst = days.length < 2 || days[0].rows[0].place < days.at(-1).rows[0].place;
  const lastAt = (i, end) => days[i].rows.filter((r) => r.balance === end).at(oldestFirst ? -1 : 0);
  const firstAt = (i, start) => days[i].rows.filter((r) => r.balance - r.cents === start).at(oldestFirst ? 0 : -1);
  const spans = [];
  const unclear = /* @__PURE__ */ new Set();
  const add = (start, end, cents, shows, doubt) => {
    const span = { from: Math.max(start, from), to: Math.min(end, to), cents, rows: shows ? [shows] : [] };
    if (span.from > span.to) return;
    spans.push(span);
    if (cents === null) for (const r of doubt) unclear.add(r);
  };
  if (days.length > 0) {
    const first = only(0);
    add(from, days[0].day - 1, first && first[0], first ? firstAt(0, first[0]) : void 0, days[0].rows);
  }
  days.forEach((d, i) => {
    const until = (days[i + 1]?.day ?? to + 1) - 1;
    const [own, next] = [only(i), only(i + 1)];
    if (cut.has(i + 1)) return add(d.day, until, null, void 0, [...d.rows, ...days[i + 1].rows]);
    if (d.ends?.size === 0 && d.day >= from) for (const r of d.rows) unclear.add(r);
    if (own) add(d.day, until, own[1], lastAt(i, own[1]), []);
    else add(d.day, until, next && next[0], next ? firstAt(i + 1, next[0]) : void 0, d.rows);
  });
  const missing = rows.filter((r) => r.balance === null && r.posted >= from);
  return { spans, missing, unclear: [...unclear].filter((r) => r.balance !== null) };
}

// node_modules/@banklink/facts/facts/days.ts
var dayFrom = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
var addDays = (day, n) => dayFrom(dayNum(day) + n);
var monthOf = (day) => day.slice(0, 7);
var isDay = (x) => typeof x === "string" && /^(?:19|2\d)\d{2}-\d{2}-\d{2}$/.test(x) && dayFrom(dayNum(x)) === x;
function overlap(a, b) {
  const from = a.from > b.from ? a.from : b.from;
  const to = a.to < b.to ? a.to : b.to;
  return from <= to ? { from, to } : null;
}
function fullMonths(range) {
  const out = [];
  let first = `${monthOf(range.from)}-01`;
  for (; ; ) {
    const next = `${monthOf(addDays(first, 31))}-01`;
    if (addDays(next, -1) > range.to) return out;
    if (first >= range.from) out.push(monthOf(first));
    first = next;
  }
}

// node_modules/@banklink/facts/knowledge/patterns.ts
var SAVINGS = /\b(SAVINGS?|INVEST(MENTS?)?|TFSA|TAX FREE|UNIT TRUSTS?|MONEY MARKET|NOTICE DEPOSIT|FIXED DEPOSIT|POCKET|EASYSAVE|GOALSAVE|JUST ?INVEST)\b/;
var STRUCTURAL = [
  // Returned debit orders. The credit is the bank putting the money back.
  {
    id: "returned-debit",
    direction: "credit",
    event: "returned_debit",
    category: "reversal",
    subcategory: "returned_debit_order",
    confidence: "high",
    re: /\b(RETURNED|UNPAID|DISHONOU?RED|STOPPED|DISPUTED|REJECTED|RTD|R\/D|REVERSED?|REVERSAL(?: OF)?)\b.*\b(DEBIT ORDERS?|D\/O|DEBICHECK|NAEDO|AEDO|MAGTAPE DEBIT|ACB DEBIT)\b|\b(DEBIT ORDERS?|D\/O|DEBICHECK|NAEDO|AEDO)\b.*\b(RETURNED|UNPAID|REVERSAL|REVERSED|DISHONOU?RED|DISPUTED|RTD|REJECTED)\b|\b(INSUFFICIENT FUNDS|NOT PROVIDED FOR)\b/,
    reason: "bank wording for a returned debit order"
  },
  {
    id: "fee-returned-item",
    direction: "debit",
    event: "fee",
    category: "bank_fees",
    subcategory: "returned_item_fee",
    confidence: "high",
    re: /\b(UNPAID|RETURNED|DISHONOU?R(ED)?|DISPUTED?|REJECTED|INSUFFICIENT FUNDS?|DECLINED)\b.*\b(FEE|FEES|CHARGE)\b|^(FEE|CHARGE)\b.*\b(UNPAID|RETURNED|DISHONOU?R(ED)?|DECLINED)\b/,
    reason: "bank fee for a returned or declined item"
  },
  {
    id: "fnb-hash-fee",
    direction: "debit",
    event: "fee",
    category: "bank_fees",
    confidence: "high",
    banks: ["fnb"],
    re: /^#[A-Z]/,
    reason: "FNB marks its own charges with #"
  },
  {
    id: "std-fee-prefix",
    direction: "debit",
    event: "fee",
    category: "bank_fees",
    confidence: "high",
    banks: ["standard_bank"],
    re: /^FEE ?[-:]/,
    reason: "Standard Bank marks its own charges with FEE-"
  },
  {
    id: "fee-wording",
    direction: "debit",
    event: "fee",
    category: "bank_fees",
    confidence: "high",
    re: /^#(?:MONTHLY|SERVICE|SMS|ADMIN|EFT|ELECTRONIC|INT|CARD|ATM|CASH|VALUE)|\bSERVICE FEES?\b|\bSMS NOTIFICATION|\b(?:ACCOUNT|ADMIN(?:ISTRATION)?|MONTHLY|MAINTENANCE|MANAGEMENT|ATM|WITHDRAWAL|CASH DEPOSIT|CARD|DEBIT ORDER|EFT|PAYSHAP|PAYMENT|TRANSACTION|NOTIFICATION|FOREIGN|INTERNATIONAL|CONVERSION|TRF|TRANSFER|BALANCE ENQUIRY) (?:TRANSACTION )?(?:FEES?|CHARGES?)\b|^FEE ?[-:]|^(?:BANK|OTHER|SUNDRY) CHARGES?\b/,
    not: /\b(SCHOOL|TUITION|STUDY|COLLEGE|UNIVERSIT|LEVY|GYM)\b/,
    reason: "bank fee wording"
  },
  {
    id: "interest-charged",
    direction: "debit",
    event: "interest",
    category: "bank_fees",
    subcategory: "interest_charged",
    confidence: "high",
    re: /\b(DEBIT INTEREST|INTEREST (CHARGED?|DEBIT(ED)?|ON OVERDRAFT)|OVERDRAFT INTEREST|EXCESS INTEREST)\b/,
    reason: "bank wording for interest charged"
  },
  {
    id: "fnb-credit-rate",
    direction: "credit",
    event: "interest",
    category: "interest_income",
    confidence: "high",
    banks: ["fnb"],
    re: /^CR\.? ?INT\b/,
    reason: "FNB credit interest reference"
  },
  {
    id: "interest-earned",
    direction: "credit",
    event: "interest",
    category: "interest_income",
    confidence: "high",
    re: /\b(CREDIT INTEREST|INTEREST (RECEIVED|EARNED|PAID|CREDIT(ED)?|CAPITALISED)|INT ON CREDIT BALANCE)\b/,
    reason: "bank wording for interest received"
  },
  {
    id: "cash-deposit",
    direction: "credit",
    event: "cash_deposit",
    category: "uncategorised",
    subcategory: "cash_deposit",
    confidence: "low",
    re: /\b(CASH DEPOSIT|ADT (CASH )?DEPO?SIT|ATM (CASH )?DEPOSIT|CASH ACCEPTED)\b/,
    reason: "cash deposit: the bank does not say where the cash came from"
  },
  {
    id: "reversal",
    direction: "credit",
    event: "reversal",
    category: "reversal",
    confidence: "high",
    re: /\bREVERS(AL|ED)\b|\bCHARGEBACK\b/,
    reason: "bank wording for a reversal"
  },
  {
    id: "refund",
    direction: "credit",
    event: "refund",
    category: "refund",
    confidence: "high",
    re: /\bREFUND(ED|S)?\b/,
    not: /\bSARS\b/,
    reason: "refund wording"
  },
  {
    id: "atm",
    direction: "debit",
    event: "cash_withdrawal",
    category: "cash_withdrawal",
    confidence: "high",
    re: /\b(ATM|CASH WITHDRAWAL|CARDLESS (CASH|WITHDRAWAL)|CELL(PHONE)? CASH|AUTOBANK CASH|CASH@?TILL|CASHBACK AT TILL)\b/,
    not: /\b(FEE|FEES|CHARGE)\b/,
    reason: "cash withdrawal"
  },
  {
    id: "send-cash",
    direction: "debit",
    event: "cash_withdrawal",
    category: "cash_withdrawal",
    subcategory: "cash_sent",
    confidence: "medium",
    re: /\b(E-?WALLET|INSTANT MONEY|CASH ?SEND|SEND CASH|MOBILE MONEY)\b/,
    not: /\b(FEE|FEES|CHARGE)\b/,
    reason: "cash sent to a phone number"
  },
  {
    id: "savings-transfer",
    direction: "debit",
    event: "own_transfer",
    category: "savings_investment",
    confidence: "high",
    re: /\b(TRANSFER TO|FNB APP TRANSFER|IB TRANSFER|OWN ACCOUNT|INTER-?ACCOUNT|AUTO ?SAVE)\b/,
    and: SAVINGS,
    reason: "transfer to a savings or investment account"
  },
  {
    id: "own-transfer-out",
    direction: "debit",
    event: "own_transfer",
    category: "transfer_out",
    confidence: "high",
    re: /\bOWN ACCOUNTS?\b|\bINTER-?ACCOUNT\b|\bTRANSFER BETWEEN\b/,
    reason: "bank wording for a transfer between your own accounts"
  },
  {
    id: "own-transfer-in",
    direction: "credit",
    event: "own_transfer",
    category: "transfer_in",
    confidence: "high",
    re: /\bOWN ACCOUNTS?\b|\bINTER-?ACCOUNT\b|\bTRANSFER BETWEEN\b|^FNB APP TRANSFER FROM\b/,
    reason: "bank wording for a transfer between your own accounts"
  },
  {
    id: "std-ib-transfer",
    event: "own_transfer",
    direction: "credit",
    category: "transfer_in",
    confidence: "medium",
    banks: ["standard_bank"],
    re: /^IB TRANSFER FROM\b/,
    reason: "Standard Bank uses TRANSFER, not PAYMENT, between your own accounts"
  },
  {
    id: "loan-payout",
    direction: "credit",
    category: "loan_received",
    confidence: "high",
    re: /\b(LOAN (PAY ?OUT|ADVANCE|DISBURSEMENT|PROCEEDS|CREDIT|DEPOSIT)|(PERSONAL|SHORT TERM|PAYDAY) LOAN|CREDIT FACILITY ADVANCE)\b/,
    reason: "bank wording for a loan being paid out"
  },
  // SARS
  { id: "sars-in", direction: "credit", event: "refund", category: "refund", subcategory: "sars_refund", confidence: "high", re: /\bSARS\b|\bREVENUE SERVICE\b/, reason: "money received from SARS" },
  { id: "sars-out", direction: "debit", category: "tax", subcategory: "sars", confidence: "high", re: /\bSARS\b|\bREVENUE SERVICE\b/, reason: "payment to SARS" }
];
var REFERENCE = [
  // Credits
  { id: "salary", direction: "credit", category: "salary", confidence: "high", re: /\b(SALARY|SALARIES|PAYROLL|WAGES?)\b|\b(?:MAGTAPE|ACB|EFT) CREDIT.*\bSAL\b/, not: /\b(LOAN|ADVANCE)\b/, reason: "salary or payroll wording" },
  { id: "bonus", direction: "credit", category: "salary", subcategory: "bonus", confidence: "medium", re: /\bBONUS\b/, reason: "bonus wording" },
  { id: "sal", direction: "credit", category: "salary", confidence: "medium", re: /\bSAL\b/, reason: "SAL abbreviation" },
  { id: "grant", direction: "credit", category: "other_income", subcategory: "social_grant", confidence: "high", re: /\bSASSA\b|\bSOCIAL GRANT\b/, reason: "social grant wording" },
  { id: "uif", direction: "credit", category: "other_income", subcategory: "uif", confidence: "high", re: /\bUIF\b|\bUNEMPLOYMENT INSURANCE\b/, reason: "UIF payment wording" },
  { id: "pension-in", direction: "credit", category: "other_income", subcategory: "pension", confidence: "medium", re: /\b(PENSION|ANNUITY|GEPF)\b/, reason: "pension wording" },
  { id: "dividend", direction: "credit", category: "other_income", subcategory: "dividends", confidence: "high", re: /\bDIVIDENDS?\b/, reason: "dividend wording" },
  { id: "invoice-in", direction: "credit", category: "other_income", subcategory: "invoiced_work", confidence: "medium", re: /\b(INVOICE|INV)\b/, reason: "invoice reference on a payment received" },
  { id: "rent-in", direction: "credit", category: "other_income", subcategory: "possible_rent_received", confidence: "low", re: /\b(RENT|RENTAL)\b/, reason: "rent wording on a payment received" },
  { id: "transfer-from", direction: "credit", event: "own_transfer", category: "transfer_in", confidence: "medium", re: /\bTRANSFER FROM\b/, not: /\b(REAL ?TIME|RTC|IMMEDIATE|INSTANT|PAYSHAP)\b/, reason: "bank wording for a transfer in" },
  // Debits: credit
  { id: "fnb-card-auto", direction: "debit", category: "debt_repayment", subcategory: "credit_card", confidence: "high", banks: ["fnb"], re: /^FNBCC\b/, reason: "FNB credit card automatic payment reference" },
  { id: "home-loan", direction: "debit", category: "debt_repayment", subcategory: "home_loan", confidence: "high", re: /\b(HOME ?LOAN|BOND (REPAYMENT|PAYMENT|INSTALMENT)|MORTGAGE)\b/, reason: "home loan wording" },
  { id: "vehicle-finance", direction: "debit", category: "debt_repayment", subcategory: "vehicle_finance", confidence: "high", re: /\b(VEHICLE (AND ASSET )?FINANCE|CAR FINANCE|VAF|INSTALMENT SALE)\b/, reason: "vehicle finance wording" },
  { id: "personal-loan", direction: "debit", category: "debt_repayment", subcategory: "personal_loan", confidence: "high", re: /\b(PERSONAL|TERM|REVOLVING|SHORT TERM|PAYDAY|STUDENT|STUDY) LOANS?\b|\bLOAN (REPAYMENT|INSTALL?MENT|PAYMENT)\b/, reason: "loan repayment wording" },
  { id: "credit-card", direction: "debit", category: "debt_repayment", subcategory: "credit_card", confidence: "medium", re: /\bCREDIT CARD\b|\bCARD (RE)?PAYMENT\b|\bPAY ?OFF CC\b/, not: /\bCREDIT CARD PURCH/, reason: "credit card payment wording" },
  { id: "debt-review", direction: "debit", category: "debt_repayment", subcategory: "payment_distribution", confidence: "high", re: /\b(DC PARTNER|HYPHEN PDA|CONSUMER PROTECTION TRUST|CARTEL PDA|NATIONAL PDA)\b/, reason: "payment distribution agency name" },
  { id: "loan-word", direction: "debit", category: "debt_repayment", confidence: "medium", re: /\b(LOANS?|BOND|STORE CARD)\b/, reason: "general loan wording" },
  // Debits: other fixed wording
  { id: "retirement", direction: "debit", category: "retirement", confidence: "medium", re: /\b(RETIREMENT( ANNUIT(Y|IES))?|RETIRE|PROVIDENT FUND|PENSION FUND|PRESERVATION FUND)\b/, reason: "retirement wording" },
  { id: "medical-aid", direction: "debit", category: "medical", subcategory: "medical_scheme", confidence: "high", re: /\bMEDICAL (AID|SCHEME)\b/, reason: "medical scheme wording" },
  { id: "prepaid-electricity", direction: "debit", category: "utilities", subcategory: "electricity", confidence: "high", re: /\bPREPAID ELEC|\bELECTRICITY\b/, reason: "electricity purchase" },
  { id: "prepaid-airtime", direction: "debit", category: "telecoms", subcategory: "airtime_data", confidence: "high", re: /\bAIRTIME\b|\bDATA BUNDLE|^1SA\b/, reason: "airtime or data purchase" },
  { id: "municipality", direction: "debit", category: "utilities", subcategory: "municipal", confidence: "high", re: /\b(MUNICIPALITY|METRO(POLITAN)? MUNICIPAL|CITY OF (JOHANNESBURG|CAPE TOWN|TSHWANE|EKURHULENI)|ETHEKWINI|RATES AND TAXES)\b/, reason: "municipal payment" },
  { id: "school", direction: "debit", category: "education", confidence: "high", re: /\b(SCHOOL|UNIVERSIT|TUITION|CRECHE|PRE-?PRIMARY|LAERSKOOL|HOERSKOOL)/, reason: "education provider wording" },
  { id: "landlord", direction: "debit", category: "rent_housing", confidence: "high", re: /\b(LANDLORD|RENTAL AGENT|LEVIES|LEVY|BODY CORPORATE)\b/, reason: "landlord or levy wording" },
  { id: "tithe", direction: "debit", category: "donations", subcategory: "religious", confidence: "medium", re: /\b(TITHES?|OFFERING|DONATIONS?)\b/, reason: "donation wording" }
];
var GENERIC = [
  { id: "g-rent", direction: "debit", category: "rent_housing", confidence: "medium", re: /\bRENT\b/, reason: "rent wording" },
  { id: "g-insurance", direction: "debit", category: "insurance", confidence: "medium", re: /\b(INSURANCE|ASSURANCE|FUNERAL (COVER|PLAN|POLICY))\b/, reason: "insurance wording" },
  { id: "g-medical", direction: "debit", category: "medical", confidence: "medium", re: /\b(HOSPITAL|DENTAL|DENTIST|CLINIC|MEDICAL|PHARMACY|APTEEK|OPTOMETRIST|PATHOLOGY|RADIOLOGY|PHYSIO(THERAPY)?)\b/, reason: "medical wording" },
  { id: "g-food", direction: "debit", category: "eating_out", confidence: "medium", re: /\b(RESTAURANT|CAFE|COFFEE|PIZZA|GRILL|BISTRO|TAKEAWAYS?|BAKERY|SUSHI|BURGERS?)\b/, reason: "restaurant or takeaway wording" },
  { id: "g-grocery", direction: "debit", category: "groceries", confidence: "medium", re: /\b(SUPERMARKET|SUPERETTE|BUTCHERY|GROCER(Y|IES)?)\b/, reason: "food shop wording" },
  { id: "g-fuel", direction: "debit", category: "fuel_transport", subcategory: "fuel_station", confidence: "medium", re: /\b(FUEL|PETROL|DIESEL|SERVICE STATION|FILLING STATION)\b/, reason: "fuel wording" },
  { id: "g-transport", direction: "debit", category: "fuel_transport", confidence: "medium", re: /\b(PARKING|E-?TOLL|TOLL PLAZA)\b/, reason: "parking or toll wording" },
  { id: "g-telecoms", direction: "debit", category: "telecoms", confidence: "medium", re: /\b(FIBRE|BROADBAND)\b/, reason: "internet wording" },
  { id: "g-fun", direction: "debit", category: "entertainment", confidence: "medium", re: /\b(GYM|FITNESS|CINEMA|THEATRE)\b/, reason: "entertainment or gym wording" },
  { id: "g-gambling", direction: "debit", category: "gambling", confidence: "medium", re: /\b(CASINO|LOTTO|POWERBALL|SPORTS ?BET)\b/, reason: "gambling wording" },
  { id: "g-travel", direction: "debit", category: "travel", confidence: "medium", re: /\b(AIRLINES?|AIRWAYS|HOTELS?|GUEST ?HOUSE|LODGE)\b/, reason: "travel wording" },
  { id: "g-liquor", direction: "debit", category: "shopping", subcategory: "liquor", confidence: "medium", re: /\b(LIQUORS?|BOTTLE STORE)\b/, reason: "liquor store wording" },
  { id: "g-fee", direction: "debit", category: "bank_fees", confidence: "low", re: /\bFEE\b/, reason: "the word FEE on its own" },
  { id: "g-fees", direction: "debit", category: "education", confidence: "low", re: /\bFEES\b/, reason: "the word FEES on its own" },
  { id: "g-savings", direction: "debit", category: "savings_investment", confidence: "medium", re: SAVINGS, reason: "savings or investment wording" },
  { id: "g-transfer", direction: "debit", category: "transfer_out", confidence: "low", re: /\b(TRANSFER TO|FNB APP TRANSFER|IB TRANSFER)\b/, reason: "general transfer wording" }
];
function matchPattern(patterns, text, direction, bankId) {
  for (const p of patterns) {
    if (p.direction && p.direction !== direction) continue;
    if (p.banks && bankId && !p.banks.includes(bankId)) continue;
    if (!p.re.test(text)) continue;
    if (p.and && !p.and.test(text)) continue;
    if (p.not?.test(text)) continue;
    return p;
  }
  return null;
}

// node_modules/@banklink/facts/merchant.ts
var tokenise = (s) => s.toUpperCase().replace(/[’']/g, "").split(/[^A-Z0-9]+/).filter(Boolean);
var ALIASES = [];
for (const entry of MERCHANTS) {
  for (const [list2, ambiguous] of [[entry.aliases, false], [entry.ambiguousAliases, true]]) {
    for (const text of list2) {
      const tokens = tokenise(text);
      ALIASES.push({ entry, text, tokens, compact: tokens.join(""), ambiguous });
    }
  }
}
var BY_FIRST = /* @__PURE__ */ new Map();
for (const a of ALIASES) BY_FIRST.set(a.tokens[0], [...BY_FIRST.get(a.tokens[0]) ?? [], a]);
var BY_SHORT_NAME = /* @__PURE__ */ new Map();
for (const entry of MERCHANTS) {
  for (const text of entry.shortNames) {
    const tokens = tokenise(text);
    BY_SHORT_NAME.set(tokens.join(""), { entry, text, tokens, compact: tokens.join(""), ambiguous: false });
  }
}
var BY_ID = new Map(MERCHANTS.map((x) => [x.id, x]));
var found = (a, method, confidence) => ({
  entry: a.entry,
  match: { id: a.entry.id, name: a.entry.name, industry: a.entry.industry, matchedAlias: a.text, method, confidence }
});
function matchExact(d) {
  const tokens = tokenise(d.payee);
  const allowAmbiguous = d.channel === "card" || d.channel === "debit_order";
  let best = null;
  for (let i = 0; i < tokens.length; i++) {
    for (const a of BY_FIRST.get(tokens[i]) ?? []) {
      if (a.ambiguous && !allowAmbiguous) continue;
      if (a.tokens.length > tokens.length - i) continue;
      if (!a.tokens.every((t, k) => tokens[i + k] === t)) continue;
      if (!best || a.compact.length > best.alias.compact.length) best = { alias: a, at: i };
    }
  }
  if (!best) return null;
  const typed = d.channel === "account_payment";
  const confidence = typed || best.alias.ambiguous || best.at > 2 ? "medium" : "high";
  return found(best.alias, "exact", confidence);
}
function nameField(d) {
  if (d.shortName) return d.shortName;
  return d.channel === "debit_order" && d.payee.length > 0 && d.payee.length <= 10 ? d.payee : null;
}
function matchShortName(d) {
  const name = nameField(d);
  const alias = name && BY_SHORT_NAME.get(tokenise(name).join(""));
  return alias ? found(alias, "short_name", "high") : null;
}
function isAbbreviation(text, words) {
  if (words.length === 0) return text === "";
  const [word, ...rest] = words;
  for (let n = Math.min(word.length, text.length); n >= 3; n--) {
    if (text.startsWith(word.slice(0, n)) && isAbbreviation(text.slice(n), rest)) return true;
  }
  return false;
}
function suggestFromAbbreviation(d) {
  const name = nameField(d);
  if (!name) return null;
  const text = tokenise(name).join("");
  if (text.length < MIN_FUZZY) return null;
  const hits = new Set(ALIASES.filter((a) => a.tokens.length >= 2 && !a.ambiguous && isAbbreviation(text, a.tokens)).map((a) => a.entry));
  return hits.size === 1 ? [...hits][0] : null;
}
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      row.push(v);
      if (v < low) low = v;
    }
    if (low > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}
var MIN_FUZZY = 7;
function matchFuzzy(d) {
  return fuzzyText(d, d.payee) ?? (d.shortName ? fuzzyText(d, d.shortName) : null);
}
function fuzzyText(d, text) {
  if (d.channel === "account_payment" || d.channel === "cash" || d.channel === "prepaid") return null;
  const tokens = tokenise(text);
  if (tokens.length === 0) return null;
  const whole = tokens.join("");
  const hits = /* @__PURE__ */ new Map();
  for (const a of ALIASES) {
    if (a.ambiguous || a.compact.length < MIN_FUZZY) continue;
    let hit = false;
    if (whole.length >= MIN_FUZZY && whole.length < a.compact.length && a.compact.startsWith(whole) && whole.length * 10 >= a.compact.length * 6) hit = true;
    if (!hit && a.compact.length >= 8 && tokens[0].length > a.compact.length && tokens[0].startsWith(a.compact)) hit = true;
    if (!hit) {
      const head = tokens.slice(0, a.tokens.length).join("");
      const max = a.compact.length >= 11 ? 2 : 1;
      if (head.length >= MIN_FUZZY && head[0] === a.compact[0] && editDistance(head, a.compact, max) <= max) hit = true;
    }
    if (hit) {
      const prev = hits.get(a.entry.id);
      if (!prev || a.compact.length > prev.compact.length) hits.set(a.entry.id, a);
    }
  }
  if (hits.size !== 1) return null;
  return found([...hits.values()][0], "fuzzy", "medium");
}

// node_modules/@banklink/facts/wording.ts
var NO_MERCHANT_EVENTS = ["fee", "interest", "cash_withdrawal", "cash_deposit", "own_transfer", "information"];
function build(t, d, found2, x) {
  const event = x.event ?? "payment";
  return {
    transactionId: t.id,
    category: x.category,
    subcategory: x.subcategory ?? null,
    confidence: x.confidence,
    source: x.source,
    reason: x.reason,
    event,
    channel: d.channel,
    merchant: found2 && !NO_MERCHANT_EVENTS.includes(event) ? found2.match : null,
    processor: d.processor,
    treatment: "unmarked"
  };
}
var fromPattern = (p) => ({
  category: p.category,
  subcategory: p.subcategory,
  confidence: p.confidence,
  source: "bank_pattern",
  reason: p.reason,
  event: p.event
});
function fromMerchant(f, d) {
  const source = f.match.method === "fuzzy" ? "merchant_fuzzy" : "merchant_exact";
  for (const e of f.entry.exceptions) {
    if (!e.when.test(d.text)) continue;
    return { category: e.category, subcategory: e.subcategory, confidence: lowestConfidence([e.confidence, f.match.confidence]), source, reason: e.reason };
  }
  if (!f.entry.category) return null;
  const verb = { exact: "matches", short_name: "the registered short name of", fuzzy: "closely matches", ai: "may be" }[f.match.method];
  const caveat = f.entry.confidence === "high" ? "" : "; it sells more than one kind of thing, so what was bought is not certain";
  return {
    category: f.entry.category,
    subcategory: f.entry.subcategory,
    confidence: lowestConfidence([f.entry.confidence, f.match.confidence]),
    source,
    reason: `${verb} ${f.match.name} (${f.match.industry.toLowerCase()})${caveat}`
  };
}
var NONE = { category: "uncategorised", confidence: "low", source: "none", reason: "not enough information in the bank's description" };
function decideDebit(d, bankId, exact, fuzzy) {
  const byExact = exact && fromMerchant(exact, d);
  if (byExact) return byExact;
  const ref = matchPattern(REFERENCE, d.text, "debit", bankId);
  if (ref) return fromPattern(ref);
  const byFuzzy = fuzzy && fromMerchant(fuzzy, d);
  if (byFuzzy) return byFuzzy;
  const generic = matchPattern(GENERIC, d.text, "debit", bankId);
  if (generic) {
    const typed = d.channel === "account_payment" && generic.id !== "g-rent" && generic.id !== "g-savings";
    return { ...fromPattern(generic), ...typed ? { confidence: "low" } : {} };
  }
  const lead = suggestFromAbbreviation(d);
  if (lead?.category) {
    return { category: lead.category, subcategory: lead.subcategory, confidence: "low", source: "merchant_fuzzy", reason: `this could be short for ${lead.name}; please check` };
  }
  if (d.channel === "debit_order" || d.shortName) return { category: "other_debit_order", confidence: "low", source: "bank_pattern", reason: d.channel === "debit_order" ? "debit order to a company we don't recognise" : "laid out like a debit order, from a company we don't recognise" };
  return NONE;
}
function decideCredit(d, bankId, merchant) {
  const ref = matchPattern(REFERENCE, d.text, "credit", bankId);
  if (ref) return fromPattern(ref);
  if (!merchant) return { ...NONE, reason: "money in, but the description does not say what it was for" };
  if (d.channel === "credit_transfer" || d.channel === "account_payment" || d.shortName) {
    return { ...NONE, reason: "money in from a business: it could be pay, a refund or a claim" };
  }
  if (merchant.entry.lender && merchant.entry.category === "debt_repayment") {
    return { ...NONE, reason: "money in from a credit provider: it could be a loan or a refund" };
  }
  if (!merchant.entry.category) return { ...NONE, reason: "money in, but the description only names a bank" };
  return { category: "refund", confidence: "medium", source: merchant.match.method === "fuzzy" ? "merchant_fuzzy" : "merchant_exact", reason: `money back from ${merchant.match.name}`, event: "refund" };
}
function classifyOne(t) {
  const d = descriptorOf(t);
  const direction = t.direction;
  const bankId = t.bankId ?? null;
  const structural = matchPattern(STRUCTURAL, d.text, direction, bankId);
  if (t.amountCents === 0) {
    return build(t, d, null, {
      category: structural?.category ?? "uncategorised",
      confidence: "high",
      source: "bank_pattern",
      reason: "a note from the bank; no money moved",
      event: "information"
    });
  }
  const exact = matchShortName(d) ?? matchExact(d);
  const fuzzy = exact ? null : matchFuzzy(d);
  const merchant = exact ?? fuzzy;
  if (structural) return build(t, d, merchant, fromPattern(structural));
  return build(t, d, merchant, direction === "debit" ? decideDebit(d, bankId, exact, fuzzy) : decideCredit(d, bankId, merchant));
}

// node_modules/@banklink/facts/facts/rows.ts
var FactsInputError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "FactsInputError";
  }
};
var refuse = (where, what) => {
  throw new FactsInputError(`${where} ${what}`);
};
var TYPES = ["current", "savings", "unknown", "credit", "credit_card", "loan", "investment"];
var EVERYDAY = ["current", "savings", "unknown"];
var isEveryday = (a) => EVERYDAY.includes(a.type);
function checkDay(x, where) {
  if (!isDay(x)) refuse(where, "must be a day, YYYY-MM-DD, as the bank shows it");
}
function checkRange(r, where) {
  checkDay(r?.from, `${where}.from`);
  checkDay(r?.to, `${where}.to`);
  if (r.from > r.to) refuse(where, "must not end before it starts");
}
function checkRand(x, where) {
  if (typeof x !== "number" || !Number.isSafeInteger(Math.round(x * 100))) refuse(where, "must be an amount in rand");
}
function checkInput(input) {
  checkRange(input.requested, "requested");
  checkDay(input.fetchedOn, "fetchedOn");
  const keys = /* @__PURE__ */ new Set();
  if (!Array.isArray(input.accounts)) refuse("accounts", "must be a list");
  input.accounts.forEach((a, i) => {
    const at = `accounts[${i}]`;
    if (typeof a.key !== "string" || a.key === "" || keys.has(a.key)) refuse(`${at}.key`, "must be text, and different for every account");
    keys.add(a.key);
    if (typeof a.bankId !== "string") refuse(`${at}.bankId`, "must be text");
    if (!TYPES.includes(a.type)) refuse(`${at}.type`, `must be one of ${TYPES.join(", ")}`);
    if (a.status !== "ok" && a.status !== "failed") refuse(`${at}.status`, "must be ok or failed");
    if (a.covered) {
      if (typeof a.covered.verified !== "boolean") refuse(`${at}.covered.verified`, "must be true or false");
      if (a.covered.verified) checkRange(a.covered, `${at}.covered`);
    }
    if (!Array.isArray(a.transactions)) refuse(`${at}.transactions`, "must be a list, empty for an account that failed");
    a.transactions.forEach((t, k) => {
      const row = `${at}.transactions[${k}]`;
      checkDay(t.date, `${row}.date`);
      if (t.postedOn != null) checkDay(t.postedOn, `${row}.postedOn`);
      if (typeof t.description !== "string") refuse(`${row}.description`, "must be text");
      if (t.reference != null && typeof t.reference !== "string") refuse(`${row}.reference`, "must be text or null");
      if (t.type != null && typeof t.type !== "string") refuse(`${row}.type`, "must be text");
      if (t.direction !== "credit" && t.direction !== "debit") refuse(`${row}.direction`, "must be credit or debit");
      checkRand(t.amount, `${row}.amount`);
      if (t.balance != null) checkRand(t.balance, `${row}.balance`);
    });
    a.failedDebitOrders?.forEach((f, k) => {
      checkDay(f.date, `${at}.failedDebitOrders[${k}].date`);
      checkRand(f.amount, `${at}.failedDebitOrders[${k}].amount`);
    });
  });
}
var bankOf = (a) => a.bankId.toLowerCase().replace(/-/g, "_");
var COMMON = new Set(
  "ACCOUNT ACCOUNTS BANK BANKING BETWEEN CARD CASH CELLPHONE CHEQUE CREDIT CURRENT DEBIT DIGITAL EXTERNAL FROM IMMEDIATE INSTANT INTERNAL INTERNET INTO MAGTAPE MAIN MOBILE MONEY NONE ONLINE ORDER ORDERS PAYMENT PAYMENTS PAYSHAP REAL RECEIVED REFERENCE SAVINGS SEND SENT TIME TRANSACTION TRANSFER UNKNOWN AEDO DEBICHECK DISHONORED DISHONOURED DISPUTED FUNDS INSUFFICIENT NAEDO PROVIDED REJECTED RETURNED REVERSAL REVERSED STOPPED UNPAID".split(" ")
);
var namesIn = (text) => new Set(text.split(/[^\p{L}]+/u).filter((w) => w.length > 3 && !COMMON.has(w)));
var DEBIT_ORDER = /\b(?:DEBIT ORDERS?|D\/O|DEBICHECK|NAEDO|AEDO)\b/;
var BANK_FEE = /\b(?:DEBIT ORDERS?|D\/O|DEBICHECK|NAEDO|AEDO|UNPAID|RETURNED|REVERSAL|REVERSED|ITEM|SERVICE|TRANSACTION|ADMIN|BANK|PENALTY) (?:FEE|CHARGE)S?\b|^#? ?(?:FEE|CHARGE)S?\b/;
var NEVER_EVENTS = ["fee", "interest", "refund", "reversal", "returned_debit", "cash_withdrawal", "cash_deposit"];
var NEVER_CHANNELS = ["card", "debit_order", "prepaid", "cash"];
var GIVEN_BY_THE_BANK = /^(?:INTEREST|LIVE_BETTER_BENEFIT)$/;
var NOT_A_TRANSFER = /^(?:CARD_|CASH_|DEBIT_ORDER$|FEE$|INTEREST$|LICENCE_|LIVE_BETTER_BENEFIT$|LOTTERY$|PREPAID$|SEND_CASH$)/;
var SAYS_NOTHING = ["uncategorised", "transfer_in", "transfer_out"];
function read(t, cents, bankId) {
  const direction = cents > 0 ? "credit" : "debit";
  const own = classifyOne({
    id: "",
    sourceId: "",
    accountNumber: null,
    date: t.date,
    description: t.description,
    rawDescription: t.description,
    amountCents: cents,
    direction,
    balanceCents: null,
    currency: "ZAR",
    reference: null,
    possibleDuplicateOf: null,
    bankId
  });
  let { event, category, subcategory } = own;
  const reference = t.reference?.trim() && t.reference.trim() !== t.description.trim() ? t.reference : "";
  const { text } = parseDescriptor(`${t.description} ${reference}`);
  if (reference && SAYS_NOTHING.includes(category)) {
    const found2 = matchPattern(STRUCTURAL, text, direction, bankId) ?? matchPattern(REFERENCE, text, direction, bankId);
    if (found2) ({ category, event = "payment", subcategory = null } = found2);
  }
  const kind = (t.type ?? "").toUpperCase().replace(/[^A-Z]+/g, "_");
  const between2 = kind.includes("TRANSFER");
  const saysTransfer = between2 || event === "own_transfer" || /\b(?:TRANSFER|TRF)\b/.test(text);
  let what;
  if (cents < 0) {
    const withdrawn = event === "cash_withdrawal" && subcategory !== "cash_sent";
    if (withdrawn || kind.includes("CASH_WITHDRAWAL")) what = "cash";
    else what = event === "fee" && subcategory === "returned_item_fee" && DEBIT_ORDER.test(text) ? "returned_debit_order_fee" : "paid";
  } else if (event === "returned_debit") what = BANK_FEE.test(text) ? "reversal" : "returned_debit_order";
  else if (event === "reversal") what = "reversal";
  else if (event === "refund" || event === "interest" || GIVEN_BY_THE_BANK.test(kind)) what = "identified";
  else if (category === "loan_received" || /\bLOANS?\b/.test(text)) what = "loan";
  else if (category === "salary" && subcategory !== "bonus" && !between2) what = "salary";
  else what = SAYS_NOTHING.includes(category) || between2 ? "unidentified" : "identified";
  const never = NEVER_EVENTS.includes(event) || NEVER_CHANNELS.includes(own.channel) || DEBIT_ORDER.test(text) || what === "cash" || NOT_A_TRANSFER.test(kind);
  const open = what === "loan" || saysTransfer || SAYS_NOTHING.includes(category) || category === "savings_investment";
  return { what, half: never ? "never" : what !== "salary" && open ? "open" : "named", saysTransfer, names: namesIn(text) };
}
var paymentId = (key, place) => `${key}/${place}`;
var failedId = (key, place) => `${key}/failed-${place}`;
function readRows(input) {
  const known = /* @__PURE__ */ new Map();
  return input.accounts.filter((a) => a.status === "ok").flatMap((a) => {
    const bankId = bankOf(a);
    return a.transactions.flatMap((t, place) => {
      const size = Math.abs(toCents(t.amount));
      if (size === 0) return [];
      const cents = t.direction === "credit" ? size : -size;
      const same = JSON.stringify([bankId, t.direction, t.type ?? "", t.description, t.reference ?? ""]);
      let reading = known.get(same);
      if (!reading) known.set(same, reading = read(t, cents, bankId));
      return [{
        id: paymentId(a.key, place),
        account: a.key,
        place,
        date: t.date,
        day: dayNum(t.date),
        everyday: isEveryday(a),
        posted: dayNum(t.postedOn ?? t.date),
        cents,
        balance: t.balance == null ? null : toCents(t.balance),
        ...reading
      }];
    });
  });
}
function readFailed(input) {
  return input.accounts.filter((a) => a.status === "ok" && isEveryday(a)).flatMap((a) => (a.failedDebitOrders ?? []).map((f, place) => ({ id: failedId(a.key, place), account: a.key, place, date: f.date, day: dayNum(f.date) })));
}
var inOrder = (rows) => [...rows].sort((a, b) => a.day - b.day || (a.account < b.account ? -1 : a.account > b.account ? 1 : a.place - b.place));

// node_modules/@banklink/facts/facts/movements.ts
var RETURN_DAYS = 10;
var TRANSFER_DAYS = 5;
var FEE_DAYS = 35;
var shareName = (a, b) => [...a.names].some((w) => b.names.has(w));
function undonePayments(rows) {
  const undone = /* @__PURE__ */ new Set();
  for (const back of inOrder(rows.filter((r) => r.what === "returned_debit_order" || r.what === "reversal"))) {
    const before = inOrder(
      rows.filter((r) => r.account === back.account && r.cents === -back.cents && !undone.has(r) && back.day >= r.day && back.day - r.day <= RETURN_DAYS)
    );
    const named = before.filter((r) => shareName(r, back));
    const payment = (named.length > 0 ? named : back.names.size === 0 ? before : []).at(-1);
    if (payment) undone.add(payment);
  }
  return undone;
}
function fit(out, into) {
  if (shareName(out, into)) return 2;
  if (out.half !== "open" || into.half !== "open") return null;
  return out.saysTransfer || into.saysTransfer ? 1 : 0;
}
function ownTransfers(rows) {
  const halves = inOrder(rows.filter((r) => r.half !== "never"));
  const out = halves.filter((r) => r.cents < 0);
  const landed = /* @__PURE__ */ new Map();
  for (const r of halves) {
    if (r.cents < 0) continue;
    const at = `${r.cents}|${r.day}`;
    const there = landed.get(at);
    if (there) there.push(r);
    else landed.set(at, [r]);
  }
  const pairs = /* @__PURE__ */ new Map();
  for (const wanted of [2, 1, 0]) {
    for (let apart = 0; apart <= TRANSFER_DAYS; apart++) {
      for (const later of apart === 0 ? [0] : [apart, -apart]) {
        for (const from of out) {
          if (pairs.has(from)) continue;
          const to = landed.get(`${-from.cents}|${from.day + later}`)?.find((r) => !pairs.has(r) && r.account !== from.account && fit(from, r) === wanted);
          if (to) pairs.set(from, to).set(to, from);
        }
      }
    }
  }
  return pairs;
}
function returnedDebitOrders(rows, failed) {
  const seen = inOrder([...rows.filter((r) => r.what === "returned_debit_order"), ...failed]);
  const charged = /* @__PURE__ */ new Set();
  const feeOnly = [];
  for (const fee of inOrder(rows.filter((r) => r.what === "returned_debit_order_fee"))) {
    const its = seen.find((s) => s.account === fee.account && !charged.has(s) && Math.abs(s.day - fee.day) <= FEE_DAYS);
    if (its) charged.add(its);
    else feeOnly.push(fee);
  }
  return inOrder([...seen, ...feeOnly]);
}

// node_modules/@banklink/facts/facts/facts.ts
var FACTS_VERSION = `1.0.0+${KNOWLEDGE_VERSION}`;
var MIN_FULL_MONTHS = 3;
var FURTHEST_BACK = { standard_bank: 180, capitec: 2 * 365 - 1, nedbank: 5 * 365 };
var sumOf = (rows, kind) => ({
  value: sum(rows.map((r) => Math.abs(r.cents))),
  unit: "cents",
  kind,
  reason: null,
  rows: inOrder(rows).map((r) => r.id)
});
var datesOf = (seen) => inOrder(seen).map((s) => s.date);
var countOf = (seen) => ({
  value: seen.length,
  unit: "count",
  kind: "at_least",
  reason: null,
  rows: inOrder(seen).map((s) => s.id),
  dates: datesOf(seen)
});
var none = (unit, kind, reason, rows = []) => ({
  value: null,
  unit,
  kind,
  reason,
  rows: inOrder(rows).map((r) => r.id)
});
function coveredDays(a, days, fetchedOn) {
  if (!days || a.status === "failed") return null;
  if (a.covered?.verified === true) return overlap(days, a.covered);
  if (a.covered) {
    const first = a.transactions.map((t) => t.date).sort()[0];
    return first === void 0 ? null : overlap(days, { from: addDays(first, 1), to: days.to });
  }
  const back = FURTHEST_BACK[bankOf(a)];
  return back === void 0 ? days : overlap(days, { from: addDays(fetchedOn, -back), to: days.to });
}
function summarise(a, days, fetchedOn) {
  const covered = coveredDays(a, days, fetchedOn);
  const not_used = a.type === "loan" ? "loan_account" : a.type === "investment" ? "investment_account" : !isEveryday(a) ? "credit_account" : a.status === "failed" ? "account_failed" : null;
  return {
    key: a.key,
    bank_id: a.bankId,
    type: a.type,
    status: a.status,
    used: not_used === null,
    not_used,
    covered,
    full_months: covered ? fullMonths(covered) : [],
    lists_failed_debit_orders: a.failedDebitOrders !== void 0
  };
}
function balanceFacts(rows, used, days) {
  const spans = [];
  const missing = [];
  const unclear = [];
  let silent = used.length === 0;
  for (const a of used) {
    const own = rows.filter((r) => r.account === a.key);
    const first = own.map((r) => dayFrom(r.posted)).filter((d) => days && d >= days.from).sort()[0];
    const from = [a.covered?.from, first].filter((d) => d !== void 0).sort()[0];
    const to = a.covered?.to ?? days?.to;
    const known = from !== void 0 && to !== void 0 && from <= to ? endOfDay(own, dayNum(from), dayNum(to)) : null;
    if (!known?.spans.length) silent = true;
    spans.push(...(known?.spans ?? []).map((s) => ({ ...s, account: a.key })));
    missing.push(...known?.missing ?? []);
    unclear.push(...known?.unclear ?? []);
  }
  const reason = used.length === 0 ? "no_everyday_account" : missing.length > 0 ? "balances_missing" : unclear.length > 0 || spans.some((s) => s.cents === null) ? "balances_do_not_follow" : silent ? "no_payments" : null;
  const below = spans.filter((s) => s.cents !== null && s.cents < 0);
  const dates = [...new Set(below.flatMap((s) => Array.from({ length: s.to - s.from + 1 }, (_, i) => dayFrom(s.from + i))))].sort();
  const because = reason === "balances_missing" ? missing : unclear;
  const days_below_zero = reason && dates.length === 0 ? { ...none("days", "at_least", reason, because), dates } : { value: dates.length, unit: "days", kind: reason ? "at_least" : "sum", reason: null, rows: [...new Set(inOrder(below.flatMap((s) => s.rows)).map((r) => r.id))], dates };
  const lowest = reason ? null : spans.reduce((low, s) => s.cents < low.cents || s.cents === low.cents && s.from < low.from ? s : low);
  return {
    days_below_zero,
    lowest_end_of_day: lowest ? { value: lowest.cents, unit: "cents", kind: "sum", reason: null, rows: lowest.rows.map((r) => r.id), date: dayFrom(lowest.from), account: lowest.account } : { ...none("cents", "sum", reason, because), date: null, account: null }
  };
}
function accountFacts(input) {
  checkInput(input);
  const { requested, fetchedOn } = input;
  const days = overlap(requested, { from: requested.from, to: addDays(fetchedOn, -1) });
  const accounts = input.accounts.map((a) => summarise(a, days, fetchedOn));
  const used = accounts.filter((a) => a.used);
  const all = readRows(input);
  const undone = undonePayments(all);
  const pairs = ownTransfers(all.filter((r) => !undone.has(r)));
  const counted = all.filter((r) => r.everyday && r.date >= requested.from && r.date <= requested.to);
  const leftOut = (r) => pairs.has(r) || r.what === "returned_debit_order" || r.what === "reversal";
  const arrived = counted.filter((r) => r.cents > 0);
  const moneyIn2 = arrived.filter((r) => !leftOut(r));
  const moneyOut = counted.filter((r) => r.cents < 0 && !undone.has(r) && !pairs.get(r)?.everyday);
  const returned2 = returnedDebitOrders(all.filter((r) => r.everyday), readFailed(input)).filter((s) => s.date >= requested.from && s.date <= requested.to);
  const shared = used.length === 0 ? [] : used.map((a) => a.full_months).reduce((x, y) => x.filter((m2) => y.includes(m2)));
  const months = shared.map((month) => {
    const during = (rows) => rows.filter((r) => monthOf(r.date) === month);
    const into = during(moneyIn2);
    const salary2 = into.filter((r) => r.what === "salary");
    return {
      month,
      money_in: sumOf(into, "sum"),
      money_out: sumOf(during(moneyOut), "sum"),
      salary: { ...sumOf(salary2, "sum"), dates: datesOf(salary2) },
      unidentified_in: sumOf(into.filter((r) => r.what === "unidentified"), "estimate"),
      loan_in: sumOf(into.filter((r) => r.what === "loan"), "at_least"),
      left_out_in: sumOf(during(arrived).filter(leftOut), "estimate"),
      cash_out: sumOf(during(moneyOut).filter((r) => r.what === "cash"), "at_least"),
      returned_debit_orders: countOf(during(returned2))
    };
  });
  const enough = months.length >= MIN_FULL_MONTHS;
  const average_money_in = enough ? { value: Math.round(sum(months.map((m2) => m2.money_in.value)) / months.length), unit: "cents", kind: "sum", reason: null, rows: months.flatMap((m2) => m2.money_in.rows) } : none("cents", "sum", used.length === 0 ? "no_everyday_account" : "under_three_full_months");
  return {
    version: FACTS_VERSION,
    requested: { from: requested.from, to: requested.to },
    fetched_on: fetchedOn,
    accounts,
    months,
    period: {
      days,
      average_money_in,
      returned_debit_orders: used.length === 0 ? { ...none("count", "at_least", "no_everyday_account"), dates: [] } : countOf(returned2),
      ...balanceFacts(all, used, days)
    }
  };
}

// node_modules/@banklink/facts/facts/rules.ts
var usedAccounts = (facts) => facts.accounts.filter((a) => a.used);
var unread = (facts) => facts.accounts.filter((a) => a.not_used === "account_failed").length;
var nothingRead = (facts) => unread(facts) > 0 ? "account_failed" : "no_everyday_account";
function firstGap(facts) {
  const { days } = facts.period;
  if (!days) return facts.requested;
  for (const { covered } of usedAccounts(facts)) {
    if (!covered) return days;
    if (covered.from > days.from) return { from: days.from, to: addDays(covered.from, -1) };
    if (covered.to < days.to) return { from: addDays(covered.to, 1), to: days.to };
  }
  return null;
}
function moneyIn(facts, times, amount) {
  if (![times, amount].every((x) => Number.isFinite(x) && x > 0)) throw new FactsInputError("money_in_at_least needs times and amount above zero");
  const base = {
    rule: "money_in_at_least",
    // Up to the next cent, without letting 1.1 x 100 become 110.00000000000001.
    needed: Math.ceil(Number((times * toCents(amount)).toPrecision(12))),
    full_months: facts.months.length,
    unread_accounts: unread(facts)
  };
  const { months } = facts;
  if (months.length < MIN_FULL_MONTHS) {
    const reason = usedAccounts(facts).length === 0 ? nothingRead(facts) : "under_three_full_months";
    return { ...base, answer: "cant_tell", reason, lowest: null, rows: [] };
  }
  const month = months.reduce((low, m2) => m2.money_in.value < low.money_in.value ? m2 : low);
  const lowest = { month: month.month, money_in: month.money_in.value, loan_in: month.loan_in.value };
  const found2 = { ...base, lowest, rows: month.money_in.rows };
  if (lowest.money_in >= base.needed) return { ...found2, answer: "meets", reason: "lowest_month_is_enough" };
  if (base.unread_accounts > 0) return { ...found2, answer: "cant_tell", reason: "account_failed" };
  return { ...found2, answer: "does_not_meet", reason: "lowest_month_is_too_low" };
}
function salary(facts) {
  const seen = (m2) => m2.salary.rows.length > 0;
  const base = {
    rule: "salary_every_month",
    dates: facts.months.flatMap((m2) => m2.salary.dates),
    not_seen_in: facts.months.filter((m2) => !seen(m2)).map((m2) => m2.month),
    full_months: facts.months.length,
    unread_accounts: unread(facts),
    rows: facts.months.flatMap((m2) => m2.salary.rows)
  };
  if (usedAccounts(facts).length === 0) return { ...base, answer: "cant_tell", reason: nothingRead(facts) };
  if (facts.months.length === 0) return { ...base, answer: "cant_tell", reason: "no_full_month" };
  if (base.dates.length === 0) return { ...base, answer: "cant_tell", reason: "never_seen" };
  if (base.not_seen_in.length === 0) return { ...base, answer: "meets", reason: "seen_every_month" };
  if (base.unread_accounts > 0) return { ...base, answer: "cant_tell", reason: "account_failed" };
  return { ...base, answer: "does_not_meet", reason: "not_seen_every_month" };
}
function returned(facts) {
  const { dates, rows } = facts.period.returned_debit_orders;
  const base = { rule: "no_returned_debit_orders", dates, rows, missing: firstGap(facts), unread_accounts: unread(facts) };
  if (usedAccounts(facts).length === 0) return { ...base, answer: "cant_tell", reason: nothingRead(facts) };
  if (rows.length > 0) return { ...base, answer: "does_not_meet", reason: "seen" };
  if (!usedAccounts(facts).every((a) => a.lists_failed_debit_orders)) return { ...base, answer: "cant_tell", reason: "bank_does_not_list_them" };
  if (base.missing) return { ...base, answer: "cant_tell", reason: "days_missing" };
  if (base.unread_accounts > 0) return { ...base, answer: "cant_tell", reason: "account_failed" };
  return { ...base, answer: "meets", reason: "none_seen" };
}
function belowZero(facts) {
  const { days_below_zero: below, lowest_end_of_day: low } = facts.period;
  const base = {
    rule: "no_day_below_zero",
    dates: below.dates,
    all_days_known: low.reason === null,
    lowest: low.value === null ? null : { cents: low.value, date: low.date },
    missing: firstGap(facts),
    unread_accounts: unread(facts),
    rows: below.rows
  };
  if (usedAccounts(facts).length === 0) return { ...base, answer: "cant_tell", reason: nothingRead(facts) };
  if (below.dates.length > 0) return { ...base, answer: "does_not_meet", reason: "ended_below_zero" };
  if (low.reason === "balances_missing" || low.reason === "balances_do_not_follow" || low.reason === "no_payments") {
    return { ...base, answer: "cant_tell", reason: low.reason, rows: low.rows };
  }
  if (base.missing) return { ...base, answer: "cant_tell", reason: "days_missing" };
  if (base.unread_accounts > 0) return { ...base, answer: "cant_tell", reason: "account_failed" };
  return { ...base, answer: "meets", reason: "never_below_zero", rows: low.rows };
}
function applyRules(facts, rules) {
  return rules.map((r) => {
    switch (r.rule) {
      case "money_in_at_least":
        return moneyIn(facts, r.times, r.amount);
      case "salary_every_month":
        return salary(facts);
      case "no_returned_debit_orders":
        return returned(facts);
      case "no_day_below_zero":
        return belowZero(facts);
      default:
        throw new FactsInputError("a rule is not one of the four");
    }
  });
}
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var monthName = (m2, year = false) => `${MONTHS[Number(m2.slice(5, 7)) - 1]}${year ? ` ${m2.slice(0, 4)}` : ""}`;
var dayNames = (days) => {
  const year = days.length > 1 && addDays(days[0], 330) < days.at(-1);
  return days.map((d) => `${Number(d.slice(8))} ${monthName(d, year)}`);
};
var between = ({ from, to }) => (from === to ? dayNames([from]) : dayNames([from, to])).join(" to ");
function rand(cents) {
  const [whole, part] = [Math.floor(Math.abs(cents) / 100), Math.abs(cents) % 100];
  const grouped = String(whole).replace(/\B(?=(\d{3})+$)/g, ",");
  return `${cents < 0 ? "-" : ""}R${grouped}${part ? `.${String(part).padStart(2, "0")}` : ""}`;
}
var count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
var list = (words) => words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
var lines = (...parts) => {
  const said = parts.filter((p) => p !== false);
  return said.length === 1 ? said[0] : said.map((p) => `${p}.`).join(" ");
};
var MOST_DATES = 6;
function describe(result) {
  const failed = result.unread_accounts > 0 && `${count(result.unread_accounts, "account", "accounts")} couldn't be read`;
  if (result.reason === "no_everyday_account") return "No cheque or savings account was shared";
  const gap = "missing" in result && result.missing !== null && `${between(result.missing)} is missing`;
  switch (result.rule) {
    case "money_in_at_least": {
      if (result.reason === "under_three_full_months") {
        const n = result.full_months;
        return lines(n === 0 ? "No full month" : `Only ${count(n, "full month", "full months")}`, `${MIN_FULL_MONTHS} are needed`);
      }
      if (!result.lowest) return lines(failed);
      const loan = result.lowest.loan_in > 0 ? `, of which ${rand(result.lowest.loan_in)} is called a loan` : "";
      return lines(`Lowest month: ${rand(result.lowest.money_in)}${loan}`, result.reason === "account_failed" && failed);
    }
    case "salary_every_month": {
      const { dates, not_seen_in: missing } = result;
      if (result.reason === "no_full_month") return "No full month to check";
      if (dates.length === 0) return result.reason === "never_seen" ? "No payment is called salary" : lines(failed);
      const days = dayNames(dates);
      const seen = days.length > MOST_DATES ? `${days.length} seen, the last on ${days.at(-1)}` : days.join(", ");
      const notSeen = missing.length > 0 && `Not seen in ${missing.length > 3 ? `${missing.length} of ${result.full_months} months` : list(missing.map((m2) => monthName(m2, result.full_months > 12)))}`;
      return lines(seen, notSeen, result.reason === "account_failed" && failed);
    }
    case "no_returned_debit_orders": {
      const days = dayNames(result.dates);
      if (days.length > 0) return `${days.length} seen, ${days.length > 3 ? `the last on ${days.at(-1)}` : `on ${list(days)}`}`;
      if (result.reason === "bank_does_not_list_them") return lines("None seen", "Not every bank lists failed ones");
      return lines("None seen", result.reason === "days_missing" && gap, result.reason === "account_failed" && failed);
    }
    case "no_day_below_zero": {
      const { dates, lowest } = result;
      if (dates.length > 0) {
        const days = `${result.all_days_known ? "" : "At least "}${count(dates.length, "day", "days")}`;
        return lowest ? `${days}, lowest ${rand(lowest.cents)} on ${dayNames([lowest.date])[0]}` : `${days}, the last on ${dayNames(dates).at(-1)}`;
      }
      switch (result.reason) {
        case "balances_missing":
          return count(result.rows.length, "payment has no balance", "payments have no balance");
        case "balances_do_not_follow":
          return "Some balances don't follow from the one before";
        case "no_payments":
          return "An account has no payments to show its balance";
        case "days_missing":
          return lines(gap);
        case "account_failed":
          return lines(failed);
        default:
          return `Lowest day: ${rand(lowest.cents)}`;
      }
    }
  }
}

// node_modules/@banklink/facts/facts/result.ts
var SAST_OFFSET_MS = 2 * 60 * 60 * 1e3;
var DAY = /^\d{4}-\d{2}-\d{2}$/;
function bankDay(date) {
  if (DAY.test(date)) return date;
  const ms = Date.parse(date);
  return Number.isFinite(ms) ? new Date(ms + SAST_OFFSET_MS).toISOString().slice(0, 10) : date.slice(0, 10);
}
var MAX_ACCOUNTS = 50;
var MAX_TX_PER_ACCOUNT = 2e4;
var str = (v, max = 500) => typeof v === "string" && v.length <= max ? v : null;
var num = (v) => {
  const text = typeof v === "string" ? v.replace(/[\s,]/g, "").replace(/^(-?)(?:ZAR|R)(?=[-\d])/i, "$1") : "";
  const n = typeof v === "number" ? v : text !== "" ? Number(text) : NaN;
  return Number.isFinite(n) ? n : null;
};
var DATE = /^\d{4}-\d{2}-\d{2}/;
var ResultShapeError = class extends Error {
  constructor() {
    super("result_shape_invalid");
    this.name = "ResultShapeError";
  }
};
var dayIn = (v) => {
  const s = str(v, 40);
  if (!s || !DATE.test(s) || !Number.isFinite(Date.parse(s))) return null;
  const raw = s.slice(0, 10);
  const day = /* @__PURE__ */ new Date(raw + "T00:00:00Z");
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === raw ? bankDay(s) : null;
};
function daysCovered(note) {
  if (!note || typeof note !== "object") return null;
  const from = dayIn(note.dateFrom), to = dayIn(note.dateTo);
  if (note.verified === true && from && to && from <= to) return { verified: true, from, to };
  return { verified: false, ...from ? { from } : {}, ...to ? { to } : {} };
}
function failedOrders(list2) {
  if (!Array.isArray(list2) || list2.length > MAX_TX_PER_ACCOUNT) return null;
  const out = [];
  for (const o of list2) {
    const date = dayIn(o?.date), amount = num(o?.amount);
    if (!date || amount === null) return null;
    out.push({ date, amount: Math.abs(amount), collector: str(o?.collector, 200) ?? "" });
  }
  return out;
}
function parseResult(data) {
  const d = data;
  if (!d || typeof d !== "object" || d.type !== "success" || !Array.isArray(d.accounts) || d.accounts.length > MAX_ACCOUNTS) throw new ResultShapeError();
  return d.accounts.map((entry) => {
    const a = entry?.account;
    const accountNumber = str(a?.accountNumber, 64);
    if (!accountNumber || !Array.isArray(entry?.transactions) || entry.transactions.length > MAX_TX_PER_ACCOUNT) throw new ResultShapeError();
    const transactions = entry.transactions.map((t) => {
      const date = str(t?.date, 40), amount = num(t?.amount);
      if (!date || !dayIn(date) || amount === null) throw new ResultShapeError();
      const direction = t?.direction === "credit" || t?.direction === "debit" ? t.direction : amount < 0 ? "debit" : "credit";
      return {
        sourceId: str(t?.id, 200) ?? "",
        date: bankDay(date),
        utcDay: date.slice(0, 10),
        description: str(t?.description, 1e3) ?? "",
        amount,
        currency: str(t?.currency, 8) ?? "ZAR",
        direction,
        balance: num(t?.balance),
        reference: str(t?.reference, 200),
        kind: str(t?.metadata?.type, 60),
        postedOn: dayIn(t?.metadata?.postingDate)
      };
    });
    return {
      accountNumber,
      name: str(a?.accountName, 200) ?? str(a?.nickname, 200) ?? str(a?.name, 200),
      accountType: str(a?.accountType, 40),
      availableBalance: num(a?.availableBalance),
      currentBalance: num(a?.currentBalance ?? a?.ledgerBalance ?? a?.balance),
      currency: str(a?.currency, 8),
      status: entry?.status === "failed" ? "failed" : "ok",
      error: entry?.status === "failed" ? str(entry?.message, 300) : null,
      transactions,
      covered: daysCovered(entry.coverage),
      failedDebitOrders: failedOrders(entry.failedDebitOrders)
    };
  });
}

// node_modules/@banklink/facts/facts/verify.ts
var TYPES2 = ["current", "savings", "unknown", "credit", "credit_card", "loan", "investment"];
var isType = (type) => TYPES2.includes(type ?? "");
var factsInput = ({ bankId, requested, fetchedOn, accounts }) => ({
  requested,
  fetchedOn,
  accounts: accounts.map((a) => ({
    key: a.key,
    bankId,
    type: isType(a.accountType) ? a.accountType : "unknown",
    status: a.status,
    ...a.covered ? { covered: a.covered } : {},
    transactions: a.transactions.map((t, i) => ({
      id: String(i),
      date: t.date,
      description: t.description,
      amount: Math.abs(t.amount),
      direction: t.direction,
      balance: t.balance,
      reference: t.reference,
      type: t.kind,
      postedOn: t.postedOn
    })),
    ...a.failedDebitOrders ? { failedDebitOrders: a.failedDebitOrders } : {}
  }))
});
var flags = {
  salary_every_month: "salaryEveryMonth",
  no_returned_debit_orders: "noReturnedDebitOrders",
  no_day_below_zero: "noDayBelowZero"
};
function readRentalTemplate(input) {
  const invalid = () => {
    throw new Error("Invalid rental rule template");
  };
  const t = input;
  if (!t || t.version !== 1 || t.purpose !== "rental_application" || Object.keys(t).length !== 3 || !Array.isArray(t.checks) || !t.checks.length || t.checks.length > 4) return invalid();
  const rules = { timesRent: null, salaryEveryMonth: false, noReturnedDebitOrders: false, noDayBelowZero: false };
  const seen = /* @__PURE__ */ new Set();
  for (const c of t.checks) {
    if (!c || typeof c.id !== "string" || seen.has(c.id)) return invalid();
    seen.add(c.id);
    if (c.id === "money_in_at_least") {
      if (Object.keys(c).length !== 2 || !Number.isFinite(c.multiple) || c.multiple <= 0 || c.multiple > 20) return invalid();
      rules.timesRent = c.multiple;
    } else {
      if (Object.keys(c).length !== 1 || !Object.hasOwn(flags, c.id)) return invalid();
      rules[flags[c.id]] = true;
    }
  }
  return rules;
}
function rentalChecks(rules, rentCents) {
  const checks = [];
  if (rules.timesRent && rentCents) checks.push({ rule: "money_in_at_least", times: rules.timesRent, amount: rentCents / 100 });
  for (const rule of Object.keys(flags)) {
    if (rules[flags[rule]]) checks.push({ rule });
  }
  return checks;
}

// src/verifyRules.ts
function evaluateRental(template, record, rentCents) {
  const rules = readRentalTemplate(template);
  if (record.purpose !== "rental_application" || !record.consent?.agreedAt || !record.bankId || !record.dateFrom || !record.dateTo || !Number.isFinite(Date.parse(record.completedAt))) {
    throw new Error("Expected a completed rental request with consent");
  }
  if (rules.timesRent && (!Number.isSafeInteger(rentCents) || !rentCents || rentCents <= 0 || !Number.isSafeInteger(Math.ceil(rules.timesRent * rentCents)))) throw new Error("Expected monthly rent in cents");
  const accounts = parseResult(record.data).map((a, i) => ({ ...a, key: "a" + (i + 1) }));
  const facts = accountFacts(factsInput({
    bankId: record.bankId,
    accounts,
    fetchedOn: bankDay(record.completedAt),
    requested: { from: record.dateFrom, to: record.dateTo }
  }));
  return applyRules(facts, rentalChecks(rules, rentCents ?? 0)).map((r) => ({
    id: r.rule,
    answer: r.answer,
    reason: r.reason,
    note: describe(r)
  }));
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  evaluateRental
});
