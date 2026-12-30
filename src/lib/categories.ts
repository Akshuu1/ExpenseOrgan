import { type Lesson, nearest } from "./classifier";
import { goodsInEnglish } from "./words";
import type { Category, ItemKind } from "./types";

// "Group: a, b, c"
const TREE = `
Shopping & fashion: Clothing, Footwear, Bags, Jewellery, Accessories, Watches, Laundry & dry cleaning, Alterations
Electronics & appliances: Smartphones, Laptops, Tablets, Cameras, Headphones, Televisions, Refrigerators, Washing machines, Air conditioners, Kitchen appliances, Device accessories
Grocery & household: Fruits & vegetables, Food & groceries, Dairy, Packaged food, Cleaning products, Household supplies
Food & dining: Restaurants, Cafes, Food delivery, Takeaway, Bakery, Snacks, Beverages
Home & furniture: Furniture, Decor, Kitchenware, Bedding, Home improvement, Electrical supplies, Plumbing
Transport & vehicles: Fuel, Public transport, Taxi & ride-hailing, Parking, Tolls, Vehicles, Vehicle servicing, Vehicle repairs, Vehicle accessories
Bills & utilities: Electricity, Water, Gas, Internet & broadband, Mobile, DTH, Insurance, Other utilities
Health & personal care: Pharmacy, Medical, Dental, Salon & grooming, Personal care, Fitness
Education: Books, Stationery, School fees, College fees, Courses, Exam fees
Travel: Flights, Trains, Buses, Hotels, Local transport, Travel activities
Home & living: Construction & labour, Rent, Maintenance charges, Domestic help, Home cleaning, Repairs, Installation, Pest control, Security
Entertainment & subscriptions: Streaming, Music, Gaming, Events, Cinema, Software, Memberships
Other: Gifts, Donations, Delivery & fees, Miscellaneous
`;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");

export const CATEGORIES: Category[] = TREE.trim()
  .split("\n")
  .flatMap((row) => {
    const [group, subs] = row.split(": ");
    const parentId = slug(group);
    return [
      { id: parentId, name: group, parentId: null },
      ...subs.split(", ").map((name) => ({ id: `${parentId}/${slug(name)}`, name, parentId })),
    ];
  });

export const allCategoryIds = new Set(CATEGORIES.map((c) => c.id));
export const UNSORTED = "other/miscellaneous";

export function categoryName(all: Category[], id: string): string {
  return all.find((c) => c.id === id)?.name ?? "Uncategorised";
}
export function groupOf(all: Category[], id: string): Category {
  const c = all.find((x) => x.id === id);
  const parent = c?.parentId ? all.find((x) => x.id === c.parentId) : c;
  return parent ?? { id: "other", name: "Other", parentId: null };
}

// Keyword rules, most specific first. Each word is matched from the start of a word.
// This list is the whole "AI": plain, testable, free to run, and easy to extend.
const RULES: [string, ItemKind, string][] = [
  ["home-living/installation", "service", "installation|installing|demo charge"],
  ["shopping-fashion/alterations", "service", "alteration|stitching|tailor|hemming"],
  ["other/delivery-fees", "fee", "service charge|delivery|shipping|packing|packaging charge|convenience fee|platform fee|handling|carry bag|surge"],
  ["transport-vehicles/vehicle-servicing", "service", "car service|bike service|vehicle service|engine oil|oil filter|wheel align|wheel balanc|car wash"],
  ["home-living/repairs", "service", "repair|labour|labor|gas refill|gas charging|compressor|pcb|service visit|visit charge|spare|technician|(?:deep|sofa|ac|carpet|bathroom|kitchen|tank|chimney) cleaning|(?:gas )?leak check"],
  ["electronics-appliances/device-accessories", "product", "extension board|charger|cable|adapter|power bank|mouse|keyboard|stabilizer|stabiliser|usb|flash drive|pen drive|pendrive|hard disk|router|memory card|screen guard|phone case|laptop bag"],
  ["electronics-appliances/laptops", "product", "laptop|macbook|notebook pc|thinkpad|ideapad|vivobook|chromebook"],
  ["electronics-appliances/headphones", "product", "headphone|earphone|earbud|(?<!cotton |ear )buds|neckband|airpods|headset|airdopes"],
  ["electronics-appliances/smartphones", "product", "smartphone|iphone|galaxy s|galaxy a|galaxy m|redmi|oneplus|realme|pixel|mobile phone|5g phone"],
  ["electronics-appliances/tablets", "product", "ipad|tablet pc|galaxy tab"],
  ["electronics-appliances/televisions", "product", "television|smart tv|led tv|oled|qled"],
  ["electronics-appliances/refrigerators", "product", "refrigerator|fridge|freezer"],
  ["electronics-appliances/washing-machines", "product", "washing machine|washer|dryer"],
  ["electronics-appliances/air-conditioners", "product", "air conditioner|split ac|window ac|inverter ac|air cooler"],
  ["electronics-appliances/cameras", "product", "camera|dslr|gopro"],
  ["electronics-appliances/kitchen-appliances", "product", "microwave|mixer|grinder|oven|toaster|kettle|induction|air fryer|chimney|dishwasher|water purifier|juicer"],
  ["home-furniture/furniture", "product", "sofa|mattress|wardrobe|dining table|study table|office chair|chair|bookshelf|bed frame|recliner"],
  ["home-furniture/bedding", "product", "bedsheet|bed sheet|pillow|blanket|quilt|curtain"],
  ["home-furniture/kitchenware", "product", "cookware|kadai|tawa|pressure cooker|utensil|bottle|lunch box|crockery"],
  ["home-furniture/electrical-supplies", "product", "led bulb|bulb|ceiling fan|switch|mcb|wire"],
  ["shopping-fashion/footwear", "product", "shoe|sneaker|sandal|slipper|chappal|heels|boots|footwear"],
  ["shopping-fashion/clothing", "product", "shirt|t-shirt|tshirt|tee|jean|trouser|kurta|kurti|saree|dress|jacket|hoodie|sweater|shorts|skirt|legging|top|blazer|socks|lehenga|dupatta"],
  ["shopping-fashion/bags", "product", "handbag|backpack|wallet|trolley bag|suitcase|tote"],
  ["shopping-fashion/jewellery", "product", "necklace|earring|bracelet|gold ring|bangle|jewel"],
  ["shopping-fashion/watches", "product", "watch|smartwatch"],
  ["shopping-fashion/accessories", "product", "belt|cap|sunglass|scarf|tie"],
  ["health-personal-care/pharmacy", "consumable", "tablet|tab|capsule|syrup|paracetamol|dolo|crocin|ointment|pharmacy|medicine|strip"],
  ["health-personal-care/personal-care", "consumable", "shampoo|soap|toothpaste|face wash|sanitary|deodorant|desodorisant|cosmetic|cosmetique|perfume|lipstick|conditioner|moisturi|sunscreen|razor|toothbrush"],
  ["grocery-household/cleaning-products", "consumable", "detergent|surf excel|vim|harpic|lizol|phenyl|dishwash|floor cleaner"],
  ["grocery-household/household-supplies", "consumable", "tissue|garbage bag|foil|napkin|battery|agarbatti|incense|encens|candle"],
  ["grocery-household/dairy", "consumable", "milk|curd|paneer|butter|cheese|ghee|dahi|yogurt|amul"],
  ["grocery-household/fruits-vegetables", "consumable", "onion|potato|tomato|banana|apple|mango|spinach|carrot|vegetable|fruit|lemon|ginger|garlic|coriander"],
  ["food-dining/beverages", "food", "coffee|cappuccino|latte|tea|chai|lassi|juice|soda|cola|coke|mocktail|beer|lime|smoothie|mineral water|cold drink"],
  ["food-dining/bakery", "food", "cake|pastry|croissant|muffin"],
  ["food-dining/restaurants", "food", "biryani|naan|roti|dosa|idli|thali|curry|pizza|burger|pasta|noodle|momos|masala|tikka|sandwich|fried rice|paratha|manchurian|kebab|starter|dal|gulab jamun|ice cream"],
  ["grocery-household/packaged-food", "consumable", "biscuit|chips|maggi|cornflakes|namkeen|chocolate|bread|cereal|jam|sauce"],
  ["grocery-household/food-groceries", "consumable", "rice|atta|flour|sugar|salt|toor|oil|besan|egg|spice|turmeric|chilli|poha|rava"],
  ["education/stationery", "product", "diary|folder|document file|planner|calculator"],
  ["education/stationery", "consumable", "pen|pencil|notebook|stapler|marker|eraser"],
  ["education/books", "product", "book|novel|textbook"],
  ["transport-vehicles/fuel", "consumable", "petrol|diesel|cng|fuel"],
];

// What a shop's own name says. Only the name: "school" further down may be a school bag.
const SHOP_RULES: [string, string][] = [
  ["health-personal-care/medical", "hospital|nursing home|clinic|diagnostic|pathology|polyclinic|hospitals"],
  ["health-personal-care/medical", "optics?|opticals?|opticians?|optometrist|eye ?wear|eye ?care|titan eye|lenskart|vision express|specsavers"],
  ["education/school-fees", "public school|high school|school|vidyalaya|vidya mandir|convent"],
  ["education/college-fees", "college|university|institute of technology"],
  ["shopping-fashion/jewellery", "jeweller|jewellers|jewellery"],
  ["home-furniture/home-improvement", "hardware|paint house|sanitary"],
  ["education/books", "book depot|book store|book shop|books?\\b|book(?:nest|land|world|mart|worm|house|store|shop|point|hub)"],
  ["home-living/repairs", "home services?|(?:ac|appliance|home) repairs?"],
  ["education/stationery", "stationer|stationery"],
  ["bills-utilities/insurance", "insurance|assurance"],
  ["food-dining/bakery", "bakery|bakers|bäckerei|backerei|boulangerie|patisserie|konditorei|panaderia"],
  ["health-personal-care/salon-grooming", "salon|beauty parlour|hair studio|barber"],
  ["transport-vehicles/parking", "parking"],
];

// Whole-bill rules: the merchant or the wording says what kind of bill this is.
const BILL_RULES: [string, string, string][] = [
  ["bills-utilities/electricity", "Utility bill", "bescom|electricity|discom|msedcl|mahavitaran|tata power|bses|torrent power|tangedco|kseb|adani electricity|units consumed|kwh|energy charge"],
  ["bills-utilities/water", "Utility bill", "water board|bwssb|jal board|water supply|water bill"],
  ["bills-utilities/gas", "Utility bill", "indane|hp gas|bharat gas|piped gas|igl|mahanagar gas|lpg"],
  ["bills-utilities/internet-broadband", "Utility bill", "broadband|fiber|fibre|act fibernet|hathway|internet bill|wi-fi"],
  ["bills-utilities/mobile", "Utility bill", "postpaid|prepaid recharge|mobile bill|recharge|vodafone|airtel mobile|jio prepaid"],
  ["bills-utilities/dth", "Utility bill", "tata play|dish tv|d2h|dth"],
  ["entertainment-subscriptions/streaming", "Subscription receipt", "netflix|hotstar|prime video|sonyliv|zee5|youtube premium"],
  ["entertainment-subscriptions/music", "Subscription receipt", "spotify|gaana|jiosaavn|apple music"],
  ["entertainment-subscriptions/software", "Subscription receipt", "adobe|microsoft 365|google one|icloud|github|notion"],
  ["health-personal-care/fitness", "Subscription receipt", "gym|fitness|cult.fit|yoga"],
  ["entertainment-subscriptions/cinema", "Travel receipt", "pvr|inox|cinepolis|bookmyshow|cinemas|multiplex"],
  ["travel/flights", "Travel receipt", "indigo|air india|akasa|spicejet|boarding pass|pnr|flight"],
  ["travel/buses", "Travel receipt", "bus ticket|redbus|abhibus"],
  ["travel/trains", "Travel receipt", "irctc|railway"],
  ["travel/hotels", "Travel receipt", "hotel stay|room rent|check-in|check in date|oyo"],
  ["transport-vehicles/taxi-ride-hailing", "Travel receipt", "uber|ola cab|rapido|trip fare|ride fare"],
  ["transport-vehicles/fuel", "Shopping receipt", "petrol pump|indian oil|bharat petroleum|hindustan petroleum|petrol|diesel"],
  ["transport-vehicles/vehicle-servicing", "Repair invoice", "auto works|motor works|auto garage|car care|odometer|brake pad|wheel alignment|vehicle service"],
  ["bills-utilities/insurance", "Bill", "premium receipt|total premium|policy holder"],
  ["home-living/repairs", "Repair invoice", "service centre|service center|repair|job card|job sheet|technician"],
  ["food-dining/food-delivery", "Restaurant receipt", "swiggy|zomato"],
  ["food-dining/cafes", "Restaurant receipt", "cafe|coffee|starbucks"],
  ["food-dining/restaurants", "Restaurant receipt", "restaurant|kitchen|dhaba|bhavan|biryani|fssai.*table|table no|covers|dine in|dine-in|kot"],
  ["health-personal-care/pharmacy", "Shopping receipt", "pharmacy|medical store|medicals|medicos?|medicose|druggist|chemists?|apollo|medplus|netmeds"],
  ["grocery-household/food-groceries", "Grocery bill", "supermarket|super market|hypermarket|mini mart|minimart|kirana|grocery|provision|dmart|d-mart|more retail|reliance fresh|bigbasket|blinkit|zepto|nature's basket|spencer"],
  ["home-furniture/decor", "Shopping receipt", "zara home|home centre|h&m home|chumbak"],
  ["shopping-fashion/clothing", "Shopping receipt", "zara|h&m|westside|zudio|pantaloons|lifestyle|myntra|garments|textiles|fashion|apparel|boutique"],
  ["electronics-appliances", "Retail invoice", "croma|reliance digital|vijay sales|electronics|samsung|lg electronics|imei"],
  ["home-furniture/furniture", "Retail invoice", "ikea|pepperfry|urban ladder|furniture"],
];

// Short words must match whole ("cap" is not "capsule"); longer ones may be stems ("jewel" -> "jewellery").
const matcher = (words: string) =>
  new RegExp(`(?:^|[^a-z])(?:${words.split("|").map((w) => (w.length <= 5 ? `${w}(?:e?s)?(?![a-z])` : w)).join("|")})`, "i");
const compiled = RULES.map(([id, kind, words]) => ({ id, kind, re: matcher(words) }));
const compiledShops = SHOP_RULES.map(([id, words]) => ({ id, docType: "Bill", re: matcher(words) }));
const compiledBills = BILL_RULES.map(([id, docType, words]) => ({ id, docType, re: matcher(words) }));

// What kind of thing a category holds, for names the rules above do not know.
const KINDS: [RegExp, ItemKind][] = [
  [/^home-living\/construction/, "other"], // both the mason and the cement
  [/^other\/delivery/, "fee"],
  [/^food-dining/, "food"],
  [/^grocery|\/(pharmacy|personal-care|fuel|stationery|home-improvement|plumbing)$/, "consumable"],
  [/^(home-living|bills|travel|entertainment|health)|\/(public|taxi|parking|tolls|vehicle-servicing|vehicle-repairs|laundry|alterations|school|college|courses|exam)/, "service"],
  [/^(electronics|home-furniture|shopping|education|transport)/, "product"],
];
const kindOf = (id: string): ItemKind => RULES.find((r) => r[0] === id)?.[1] ?? KINDS.find(([re]) => re.test(id))?.[1] ?? "other";

const ALIKE = 0.3; // how much a name must look like an example we know before it is filed with it

/**
 * The learned examples decide when the name looks enough like one of them, then the keyword rules.
 * `billCategory` breaks ties: "milk" in a cafe is still best filed with the cafe.
 */
export function classifyItem(description: string, billCategory = "", lessons?: Lesson[]): { categoryId: string; kind: ItemKind } {
  const name = goodsInEnglish(description);
  const rule = compiled.find((r) => r.re.test(name));
  const like = nearest(description, lessons);
  // Stay with the rules when they are the better witness: a repair or a fee, or a word we had to translate.
  const translated = name !== description && !/[\u0900-\u097f]/.test(description);
  const need = rule && (translated || rule.kind === "service" || rule.kind === "fee") ? 0.6 : like && isKept(like.categoryId) && like.categoryId !== rule?.id ? 0.45 : billCategory ? 0.4 : ALIKE;
  const hit = like && like.alike >= need ? { id: like.categoryId, kind: rule?.id === like.categoryId ? rule.kind : kindOf(like.categoryId) } : rule;
  const dining = billCategory.startsWith("food-dining");
  // "Making Charges" is money for work, not one more thing to own.
  if (hit?.kind === "product" && /\b(?:charges?|fees?)\W*$/i.test(name)) return { categoryId: hit.id, kind: "service" };
  if (hit && !(dining && hit.kind !== "fee")) return { categoryId: hit.id, kind: hit.kind };
  if (dining) return { categoryId: hit?.id.startsWith("food-dining") ? hit.id : billCategory, kind: "food" };
  return { categoryId: billCategory || UNSORTED, kind: "other" };
}

export function classifyBill(merchant: string, text: string): { categoryId: string; docType: string } {
  // The shop's own name is far better evidence than any word further down the page.
  const hit = compiledBills.find((r) => r.re.test(merchant)) ?? compiledShops.find((r) => r.re.test(merchant)) ?? compiledBills.find((r) => r.re.test(text));
  return hit ? { categoryId: hit.id, docType: hit.docType } : { categoryId: "", docType: "Other" };
}

/** Things people keep for years and may need a warranty for. These go to Products unless unticked. */
export const isKept = (categoryId: string) => /^electronics-appliances(?!\/device-accessories)|^home-furniture\/furniture|^transport-vehicles\/vehicles$/.test(categoryId);

/** Bills that normally come back every month. */
export const isMonthly = (categoryId: string) => /^bills-utilities\/(electricity|water|gas|internet|mobile|dth)|^home-living\/(rent|maintenance|domestic|security)|^entertainment-subscriptions\/(streaming|music|software|memberships)|^health-personal-care\/fitness/.test(categoryId);
