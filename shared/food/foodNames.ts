/**
 * One spelling per food word, Hindi and English names folded together
 * ("aloo gobi" and "potato cauliflower" become the same words). Shared by the
 * server's food matching and the app's offline search, so both understand the
 * same names.
 */

/** Variant spelling or name → the one token both sides use. */
const CANONICAL: Record<string, string> = {
  // Breads
  chapati: "roti", chapatti: "roti", chappati: "roti", chapathi: "roti", phulka: "roti", fulka: "roti", rotis: "roti",
  parantha: "paratha", paratha: "paratha", prantha: "paratha", parotha: "paratha", paronthi: "paratha",
  poori: "puri", puri: "puri", luchi: "puri",
  // Rice and grains
  chawal: "rice", chaval: "rice", bhaat: "rice", bhat: "rice", sadam: "rice", saadam: "rice", annam: "rice", anna: "rice",
  khichri: "khichdi", khitchdi: "khichdi", khichadi: "khichdi", khichdi: "khichdi", khichuri: "khichdi",
  biriyani: "biryani", biriani: "biryani", briyani: "biryani",
  pulav: "pulao", pilaf: "pulao", pilau: "pulao",
  suji: "semolina", sooji: "semolina", rava: "semolina", rawa: "semolina",
  pohe: "poha", aval: "poha", chiwda: "poha", chivda: "poha", chirwa: "poha", flattened: "poha",
  daliya: "dalia", dalia: "dalia",
  // Pulses
  daal: "dal", dhal: "dal", dahl: "dal",
  arhar: "toor", tur: "toor", tuvar: "toor", toovar: "toor", toor: "toor",
  mung: "moong", moong: "moong",
  masur: "masoor", masoor: "masoor",
  urd: "urad", urad: "urad",
  chana: "chickpea", channa: "chickpea", chole: "chickpea", chhole: "chickpea", chholay: "chickpea", chickpeas: "chickpea",
  garbanzo: "chickpea", chane: "chickpea", chanay: "chickpea",
  rajmah: "rajma", rajma: "rajma",
  besan: "besan",
  // Dairy
  dahi: "curd", yogurt: "curd", yoghurt: "curd", doi: "curd", thayir: "curd", perugu: "curd",
  doodh: "milk", dudh: "milk",
  chaas: "buttermilk", chhach: "buttermilk", chaach: "buttermilk", mattha: "buttermilk", majjige: "buttermilk", mor: "buttermilk",
  // Vegetables
  aloo: "potato", alu: "potato", potatoes: "potato", batata: "potato",
  gobhi: "cauliflower", gobi: "cauliflower", phoolgobhi: "cauliflower", phoolgobi: "cauliflower", phulgobi: "cauliflower",
  palak: "spinach", saag: "saag",
  baingan: "brinjal", baigan: "brinjal", eggplant: "brinjal", aubergine: "brinjal", begun: "brinjal", vangi: "brinjal",
  bhartha: "bharta", bharta: "bharta",
  bhindi: "okra", ladyfinger: "okra", ladyfingers: "okra",
  matar: "pea", mutter: "pea", mattar: "pea", peas: "pea",
  lauki: "lauki", ghiya: "lauki", dudhi: "lauki",
  methi: "methi", fenugreek: "methi",
  gajar: "carrot", carrots: "carrot",
  pyaz: "onion", pyaaz: "onion", kanda: "onion", onions: "onion",
  tamatar: "tomato", tomatoes: "tomato",
  kheera: "cucumber", kakdi: "cucumber",
  sabji: "sabzi", subji: "sabzi", sabzee: "sabzi", subzi: "sabzi", sabzi: "sabzi",
  // Meat, fish, egg
  anda: "egg", ande: "egg", eggs: "egg", omlet: "omelette", omelet: "omelette",
  murgh: "chicken", murg: "chicken", kozhi: "chicken",
  machli: "fish", machhli: "fish", macchi: "fish", meen: "fish", maach: "fish",
  gosht: "mutton", keema: "keema", kheema: "keema", qeema: "keema",
  kabab: "kebab", kebabs: "kebab",
  bhurjee: "bhurji", bhurji: "bhurji",
  // Dishes
  idly: "idli", idlis: "idli",
  dosai: "dosa", dose: "dosa", dosas: "dosa",
  sambhar: "sambar", saambar: "sambar",
  uppma: "upma",
  pakoda: "pakora", pakode: "pakora", pakodas: "pakora", pakoras: "pakora", bhajji: "pakora", bhaji: "pakora",
  halva: "halwa", halwa: "halwa",
  payasam: "kheer", payesh: "kheer",
  samosas: "samosa",
  // Drinks and sweeteners
  chai: "tea", gur: "jaggery", gud: "jaggery",
  // Cooking
  fry: "fried", fries: "fried",
  // Short forms
  veg: "vegetable", veggie: "vegetable", veggies: "vegetable", vegetables: "vegetable", mix: "mixed",
};

function lookup(word: string): string | undefined {
  return Object.hasOwn(CANONICAL, word) ? CANONICAL[word] : undefined;
}

/** "almonds" → "almond"; leaves "ss" endings and short words alone. */
export function singular(word: string): string {
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}

/** The word as both sides spell it: "Chapatis" → "roti", "aloo" → "potato", "almonds" → "almond". */
export function canonicalWord(word: string): string {
  return lookup(word) ?? lookup(singular(word)) ?? singular(word);
}
