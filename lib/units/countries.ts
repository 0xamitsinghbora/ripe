import * as Localization from "expo-localization";
import type { ScaleUnit } from "../scale/units";

export type CountryInfo = {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  flag: string;
  region: string; // Continent / area
  measurementSystem: "metric" | "imperial";
  weightUnit: "kg" | "lbs";
  heightUnit: "cm" | "ft_in";
  scaleUnit: ScaleUnit;
  defaultHeight: number; // in meters (realistic adult average for country)
  defaultWeight: number; // in kg (realistic adult average for country)
  currencyCode: string;
  currencySymbol: string;
  budgetTiers: {
    budget: { monthly: number; formatted: string; daily: string; desc: string };
    moderate: {
      monthly: number;
      formatted: string;
      daily: string;
      desc: string;
    };
    premium: {
      monthly: number;
      formatted: string;
      daily: string;
      desc: string;
    };
  };
};

/**
 * Curated country definitions covering all continents and major global regions.
 * Any ISO country code not explicitly listed here is automatically resolved
 * with full fallback support via dynamic Intl and Unicode flag generation.
 */
export const COUNTRIES: CountryInfo[] = [
  // --- North America ---
  {
    code: "US",
    name: "United States",
    flag: "🇺🇸",
    region: "North America",
    measurementSystem: "imperial",
    weightUnit: "lbs",
    heightUnit: "ft_in",
    scaleUnit: "oz",
    defaultHeight: 1.78, // ~5'10"
    defaultWeight: 79.4, // ~175 lbs
    currencyCode: "USD",
    currencySymbol: "$",
    budgetTiers: {
      budget: {
        monthly: 150,
        formatted: "$150 / mo",
        daily: "~$5 / day",
        desc: "Affordable nutrient-dense staples: Lentils, brown rice, eggs, tofu, oats, bananas & seasonal vegetables.",
      },
      moderate: {
        monthly: 300,
        formatted: "$300 / mo",
        daily: "~$10 / day",
        desc: "Healthy variety: Greek yogurt, chicken breast, paneer/tofu, mixed berries, sweet potatoes & olive oil.",
      },
      premium: {
        monthly: 500,
        formatted: "$500+ / mo",
        daily: "~$17 / day",
        desc: "Top-tier superfoods: Wild salmon, organic avocados, fresh berries, walnuts, quinoa & cold-pressed oils.",
      },
    },
  },
  {
    code: "CA",
    name: "Canada",
    flag: "🇨🇦",
    region: "North America",
    // Canadians overwhelmingly use lbs and ft/in colloquially for body height & weight
    measurementSystem: "imperial",
    weightUnit: "lbs",
    heightUnit: "ft_in",
    scaleUnit: "g",
    defaultHeight: 1.78,
    defaultWeight: 79.0,
    currencyCode: "CAD",
    currencySymbol: "C$",
    budgetTiers: {
      budget: {
        monthly: 200,
        formatted: "C$200 / mo",
        daily: "~C$7 / day",
        desc: "Economical Canadian staples: Oats, pulses, eggs, ground turkey, potatoes & root vegetables.",
      },
      moderate: {
        monthly: 400,
        formatted: "C$400 / mo",
        daily: "~C$13 / day",
        desc: "Nutritious selection: Greek yogurt, chicken breast, Atlantic salmon, berries & greens.",
      },
      premium: {
        monthly: 650,
        formatted: "C$650+ / mo",
        daily: "~C$22 / day",
        desc: "Premium organic foods: Wild Pacific salmon, organic produce, grass-fed meats & nuts.",
      },
    },
  },
  {
    code: "MX",
    name: "Mexico",
    flag: "🇲🇽",
    region: "North America",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.7,
    defaultWeight: 73.0,
    currencyCode: "MXN",
    currencySymbol: "Mex$",
    budgetTiers: {
      budget: {
        monthly: 2000,
        formatted: "Mex$2,000 / mo",
        daily: "~Mex$65 / day",
        desc: "Mexican staples: Frijoles, arroz, huevos, pechuga de pollo, nopales y tortillas.",
      },
      moderate: {
        monthly: 4000,
        formatted: "Mex$4,000 / mo",
        daily: "~Mex$130 / day",
        desc: "Variedad saludable: Pollo, pescado blanco, aguacate, queso panela y verduras frescas.",
      },
      premium: {
        monthly: 7500,
        formatted: "Mex$7,500+ / mo",
        daily: "~Mex$250 / day",
        desc: "Alimentos selectos: Salmón, cortes magros, frutos secos, chía y productos orgánicos.",
      },
    },
  },

  // --- Europe ---
  {
    code: "GB",
    name: "United Kingdom",
    flag: "🇬🇧",
    region: "Europe",
    measurementSystem: "imperial",
    weightUnit: "lbs",
    heightUnit: "ft_in",
    scaleUnit: "g",
    defaultHeight: 1.77,
    defaultWeight: 77.0,
    currencyCode: "GBP",
    currencySymbol: "£",
    budgetTiers: {
      budget: {
        monthly: 120,
        formatted: "£120 / mo",
        daily: "~£4 / day",
        desc: "Budget UK staples: Porridge oats, eggs, lentils, wholewheat bread, canned tuna & seasonal veg.",
      },
      moderate: {
        monthly: 240,
        formatted: "£240 / mo",
        daily: "~£8 / day",
        desc: "Balanced nutrition: Skyr/Greek yoghurt, lean chicken breasts, salmon fillets & fresh berries.",
      },
      premium: {
        monthly: 400,
        formatted: "£400+ / mo",
        daily: "~£13 / day",
        desc: "Premium organic: Wild Scottish salmon, grass-fed beef, organic avocados & superfoods.",
      },
    },
  },
  {
    code: "DE",
    name: "Germany",
    flag: "🇩🇪",
    region: "Europe",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.8,
    defaultWeight: 78.0,
    currencyCode: "EUR",
    currencySymbol: "€",
    budgetTiers: {
      budget: {
        monthly: 150,
        formatted: "€150 / mo",
        daily: "~€5 / day",
        desc: "Ermäßigte Grundnahrungsmittel: Haferflocken, Magerquark, Eier, Hülsenfrüchte & saisonales Gemüse.",
      },
      moderate: {
        monthly: 300,
        formatted: "€300 / mo",
        daily: "~€10 / day",
        desc: "Ausgewogene Vielfalt: Hähnchenbrust, Lachs, Magerquark, Beeren & Vollkornbrot.",
      },
      premium: {
        monthly: 500,
        formatted: "€500+ / mo",
        daily: "~€17 / day",
        desc: "Bio-Spitzenqualität: Bio-Rindfleisch, Wildlachs, Avocados, Nüsse & Bio-Beeren.",
      },
    },
  },
  {
    code: "FR",
    name: "France",
    flag: "🇫🇷",
    region: "Europe",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.77,
    defaultWeight: 74.0,
    currencyCode: "EUR",
    currencySymbol: "€",
    budgetTiers: {
      budget: {
        monthly: 160,
        formatted: "€160 / mo",
        daily: "~€5 / day",
        desc: "Aliments de base économiques : Lentilles, œufs, flocons d'avoine, fromage blanc et légumes.",
      },
      moderate: {
        monthly: 320,
        formatted: "€320 / mo",
        daily: "~€11 / day",
        desc: "Équilibre et qualité : Filets de poulet, poisson blanc, huile d'olive, yaourt grec et fruits frais.",
      },
      premium: {
        monthly: 550,
        formatted: "€550+ / mo",
        daily: "~€18 / day",
        desc: "Produits nobles : Saumon bio, viandes fermières Label Rouge, avocat et oléagineux.",
      },
    },
  },
  {
    code: "IT",
    name: "Italy",
    flag: "🇮🇹",
    region: "Europe",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.76,
    defaultWeight: 74.0,
    currencyCode: "EUR",
    currencySymbol: "€",
    budgetTiers: {
      budget: {
        monthly: 150,
        formatted: "€150 / mo",
        daily: "~€5 / day",
        desc: "Alimenti base: Legumi, uova, riso integrale, ricotta e verdure di stagione.",
      },
      moderate: {
        monthly: 300,
        formatted: "€300 / mo",
        daily: "~€10 / day",
        desc: "Dieta mediterranea: Petto di pollo, pesce azzurro, olio extravergine d'oliva e frutta fresca.",
      },
      premium: {
        monthly: 500,
        formatted: "€500+ / mo",
        daily: "~€17 / day",
        desc: "Eccellenze bio: Salmone fresco, bresaola artigianale, noci e prodotti biologici.",
      },
    },
  },
  {
    code: "ES",
    name: "Spain",
    flag: "🇪🇸",
    region: "Europe",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.75,
    defaultWeight: 73.0,
    currencyCode: "EUR",
    currencySymbol: "€",
    budgetTiers: {
      budget: {
        monthly: 140,
        formatted: "€140 / mo",
        daily: "~€4.5 / day",
        desc: "Básicos mediterráneos: Legumbres, huevos, avena, atún al natural y hortalizas.",
      },
      moderate: {
        monthly: 280,
        formatted: "€280 / mo",
        daily: "~€9 / day",
        desc: "Equilibrio saludable: Pollo, merluza, aceite de oliva virgen extra y fruta de temporada.",
      },
      premium: {
        monthly: 480,
        formatted: "€480+ / mo",
        daily: "~€16 / day",
        desc: "Superalimentos y calidad: Salmón salvaje, aguacate, frutos secos y carnes selectas.",
      },
    },
  },
  {
    code: "NL",
    name: "Netherlands",
    flag: "🇳🇱",
    region: "Europe",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.82,
    defaultWeight: 79.0,
    currencyCode: "EUR",
    currencySymbol: "€",
    budgetTiers: {
      budget: {
        monthly: 160,
        formatted: "€160 / mo",
        daily: "~€5 / day",
        desc: "Betaalbare basisvoeding: Havermout, magere kwark, eieren, peulvruchten en seizoensgroenten.",
      },
      moderate: {
        monthly: 320,
        formatted: "€320 / mo",
        daily: "~€11 / day",
        desc: "Gezonde variatie: Kipfilet, zalm, magere kwark, verse bessen en volkoren producten.",
      },
      premium: {
        monthly: 520,
        formatted: "€520+ / mo",
        daily: "~€17 / day",
        desc: "Biologische kwaliteit: Wilde zalm, biologisch vlees, avocado's en noten.",
      },
    },
  },
  {
    code: "SE",
    name: "Sweden",
    flag: "🇸🇪",
    region: "Europe",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.8,
    defaultWeight: 78.0,
    currencyCode: "SEK",
    currencySymbol: "kr",
    budgetTiers: {
      budget: {
        monthly: 1800,
        formatted: "1 800 kr / mo",
        daily: "~60 kr / day",
        desc: "Prisvärda basvaror: Havregryn, kvarg, ägg, baljväxter och rotfrukter.",
      },
      moderate: {
        monthly: 3500,
        formatted: "3 500 kr / mo",
        daily: "~115 kr / day",
        desc: "Hälsosam variation: Kycklingfilé, lax, kvarg, bär och rågbröd.",
      },
      premium: {
        monthly: 5800,
        formatted: "5 800+ kr / mo",
        daily: "~190 kr / day",
        desc: "Ekologiska råvaror: Vildfångad lax, ekologiskt kött, avokado och nötter.",
      },
    },
  },
  {
    code: "CH",
    name: "Switzerland",
    flag: "🇨🇭",
    region: "Europe",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.78,
    defaultWeight: 76.0,
    currencyCode: "CHF",
    currencySymbol: "CHF",
    budgetTiers: {
      budget: {
        monthly: 250,
        formatted: "CHF 250 / mo",
        daily: "~CHF 8 / day",
        desc: "Grundnahrungsmittel: Haferflocken, Magerquark, Eier und saisonales Gemüse.",
      },
      moderate: {
        monthly: 500,
        formatted: "CHF 500 / mo",
        daily: "~CHF 16 / day",
        desc: "Ausgewogen: Schweizer Pouletbrust, Fisch, Beeren und gesunde Fette.",
      },
      premium: {
        monthly: 850,
        formatted: "CHF 850+ / mo",
        daily: "~CHF 28 / day",
        desc: "Bio-Knospe Spitzenqualität: Bio-Fleisch, Wildfang, Avocados und Nüsse.",
      },
    },
  },
  {
    code: "PL",
    name: "Poland",
    flag: "🇵🇱",
    region: "Europe",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.78,
    defaultWeight: 76.0,
    currencyCode: "PLN",
    currencySymbol: "zł",
    budgetTiers: {
      budget: {
        monthly: 600,
        formatted: "600 zł / mo",
        daily: "~20 zł / day",
        desc: "Podstawowe produkty: Owsianka, twaróg chudy, jajka, kasze i warzywa.",
      },
      moderate: {
        monthly: 1200,
        formatted: "1 200 zł / mo",
        daily: "~40 zł / day",
        desc: "Zbilansowana dieta: Pierś z kurczaka, łosoś, warzywa, owoce i oliwa.",
      },
      premium: {
        monthly: 2000,
        formatted: "2 000+ zł / mo",
        daily: "~65 zł / day",
        desc: "Produkty ekologiczne: Dzikie ryby, mięso bio, orzechy i awokado.",
      },
    },
  },

  // --- South Asia ---
  {
    code: "IN",
    name: "India",
    flag: "🇮🇳",
    region: "South Asia",
    measurementSystem: "metric",
    weightUnit: "kg",
    // Indians give their height in feet and inches.
    heightUnit: "ft_in",
    scaleUnit: "g",
    defaultHeight: 1.65, // NFHS-5: men ~165 cm, women ~152 cm
    defaultWeight: 65.0,
    currencyCode: "INR",
    currencySymbol: "₹",
    budgetTiers: {
      budget: {
        monthly: 3500,
        formatted: "₹3,500 / mo",
        daily: "~₹115 / day",
        desc: "High-yield Indian staples: Moong/toor dal, brown rice, whole wheat roti, eggs, soya chunks & seasonal sabzi.",
      },
      moderate: {
        monthly: 7500,
        formatted: "₹7,500 / mo",
        daily: "~₹250 / day",
        desc: "Nutritious variety: Low-fat paneer, fresh curd, chicken breast, rajma, chana, sprouts & seasonal fruits.",
      },
      premium: {
        monthly: 15000,
        formatted: "₹15,000+ / mo",
        daily: "~₹500 / day",
        desc: "Top-tier superfoods: Tawa fish fillet, desi ghee, almonds, walnuts, organic quinoa, avocados & imported produce.",
      },
    },
  },
  {
    code: "PK",
    name: "Pakistan",
    flag: "🇵🇰",
    region: "South Asia",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.7,
    defaultWeight: 69.0,
    currencyCode: "PKR",
    currencySymbol: "Rs",
    budgetTiers: {
      budget: {
        monthly: 12000,
        formatted: "Rs 12,000 / mo",
        daily: "~Rs 400 / day",
        desc: "Staple nutrition: Daal, roti, eggs, seasonal vegetables & chickpeas.",
      },
      moderate: {
        monthly: 25000,
        formatted: "Rs 25,000 / mo",
        daily: "~Rs 800 / day",
        desc: "Healthy balance: Chicken breast, yogurt, lentils, fruits & nuts.",
      },
      premium: {
        monthly: 45000,
        formatted: "Rs 45,000+ / mo",
        daily: "~Rs 1,500 / day",
        desc: "Premium quality: Fish fillet, desi ghee, almonds, walnuts & organic produce.",
      },
    },
  },
  {
    code: "BD",
    name: "Bangladesh",
    flag: "🇧🇩",
    region: "South Asia",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.67,
    defaultWeight: 65.0,
    currencyCode: "BDT",
    currencySymbol: "৳",
    budgetTiers: {
      budget: {
        monthly: 5000,
        formatted: "৳5,000 / mo",
        daily: "~৳165 / day",
        desc: "Affordable staples: Lentils (daal), rice, eggs & fresh seasonal vegetables.",
      },
      moderate: {
        monthly: 10000,
        formatted: "৳10,000 / mo",
        daily: "~৳330 / day",
        desc: "Nutritious variety: Freshwater fish, chicken, curd, lentils & fruits.",
      },
      premium: {
        monthly: 18000,
        formatted: "৳18,000+ / mo",
        daily: "~৳600 / day",
        desc: "Top quality: Hilsa, sea fish, lean poultry, almonds & imported greens.",
      },
    },
  },

  // --- East & Southeast Asia ---
  {
    code: "JP",
    name: "Japan",
    flag: "🇯🇵",
    region: "East Asia",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.71,
    defaultWeight: 66.0,
    currencyCode: "JPY",
    currencySymbol: "¥",
    budgetTiers: {
      budget: {
        monthly: 25000,
        formatted: "¥25,000 / mo",
        daily: "~¥800 / day",
        desc: "経済的な食材: 豆腐、納豆、卵、鶏むね肉、玄米、季節の野菜。",
      },
      moderate: {
        monthly: 45000,
        formatted: "¥45,000 / mo",
        daily: "~¥1,500 / day",
        desc: "バランスの良い健康食: 鮭、サバ、鶏ささみ、ギリシャヨーグルト、緑黄色野菜。",
      },
      premium: {
        monthly: 75000,
        formatted: "¥75,000+ / mo",
        daily: "~¥2,500 / day",
        desc: "高品質なスーパーフード: 国産有機野菜、天然魚、アボカド、ナッツ類。",
      },
    },
  },
  {
    code: "CN",
    name: "China",
    flag: "🇨🇳",
    region: "East Asia",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.72,
    defaultWeight: 69.0,
    currencyCode: "CNY",
    currencySymbol: "¥",
    budgetTiers: {
      budget: {
        monthly: 1000,
        formatted: "¥1,000 / mo",
        daily: "~¥33 / day",
        desc: "经济营养主食: 鸡蛋、豆腐、糙米、鸡胸肉及应季蔬菜。",
      },
      moderate: {
        monthly: 2000,
        formatted: "¥2,000 / mo",
        daily: "~¥65 / day",
        desc: "均衡营养选择: 优质鱼肉、牛腱子、酸奶、新鲜浆果与坚果。",
      },
      premium: {
        monthly: 3800,
        formatted: "¥3,800+ / mo",
        daily: "~¥125 / day",
        desc: "高品质膳食: 深海三文鱼、有机果蔬、牛油果及进口食材。",
      },
    },
  },
  {
    code: "KR",
    name: "South Korea",
    flag: "🇰🇷",
    region: "East Asia",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.74,
    defaultWeight: 70.0,
    currencyCode: "KRW",
    currencySymbol: "₩",
    budgetTiers: {
      budget: {
        monthly: 250000,
        formatted: "₩250,000 / mo",
        daily: "~₩8,000 / day",
        desc: "실속 식단: 두부, 달걀, 닭가슴살, 현미 및 계절 채소.",
      },
      moderate: {
        monthly: 450000,
        formatted: "₩450,000 / mo",
        daily: "~₩15,000 / day",
        desc: "균형 잡힌 건강 식단: 연어, 소고기 우둔살, 그릭요거트, 견과류.",
      },
      premium: {
        monthly: 750000,
        formatted: "₩750,000+ / mo",
        daily: "~₩25,000 / day",
        desc: "프리미엄 식재료: 자연산 생선, 유기농 채소, 아보카도 및 슈퍼푸드.",
      },
    },
  },
  {
    code: "SG",
    name: "Singapore",
    flag: "🇸🇬",
    region: "Southeast Asia",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.72,
    defaultWeight: 68.0,
    currencyCode: "SGD",
    currencySymbol: "S$",
    budgetTiers: {
      budget: {
        monthly: 250,
        formatted: "S$250 / mo",
        daily: "~S$8 / day",
        desc: "Affordable staples: Tofu, eggs, chicken breast, brown rice & market greens.",
      },
      moderate: {
        monthly: 500,
        formatted: "S$500 / mo",
        daily: "~S$16 / day",
        desc: "Healthy variety: Salmon fillets, Greek yogurt, berries & organic leafy greens.",
      },
      premium: {
        monthly: 850,
        formatted: "S$850+ / mo",
        daily: "~S$28 / day",
        desc: "Top superfoods: Air-flown fish, organic produce, avocados & mixed nuts.",
      },
    },
  },
  {
    code: "AU",
    name: "Australia",
    flag: "🇦🇺",
    region: "Oceania",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.78,
    defaultWeight: 78.0,
    currencyCode: "AUD",
    currencySymbol: "A$",
    budgetTiers: {
      budget: {
        monthly: 220,
        formatted: "A$220 / mo",
        daily: "~A$7 / day",
        desc: "Nutritious Australian staples: Rolled oats, eggs, kangaroo/beef mince, lentils & local veg.",
      },
      moderate: {
        monthly: 450,
        formatted: "A$450 / mo",
        daily: "~A$15 / day",
        desc: "Fresh balance: Chicken breast, Tasmanian salmon, Greek yogurt & fresh berries.",
      },
      premium: {
        monthly: 750,
        formatted: "A$750+ / mo",
        daily: "~A$25 / day",
        desc: "Top quality: Grass-fed Australian beef, wild barramundi, organic avocados & nuts.",
      },
    },
  },
  {
    code: "NZ",
    name: "New Zealand",
    flag: "🇳🇿",
    region: "Oceania",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.78,
    defaultWeight: 78.0,
    currencyCode: "NZD",
    currencySymbol: "NZ$",
    budgetTiers: {
      budget: {
        monthly: 240,
        formatted: "NZ$240 / mo",
        daily: "~NZ$8 / day",
        desc: "Kiwi staples: Oats, eggs, dairy, kumara, lentils & seasonal vegetables.",
      },
      moderate: {
        monthly: 480,
        formatted: "NZ$480 / mo",
        daily: "~NZ$16 / day",
        desc: "Fresh selection: NZ chicken breast, salmon, Greek yoghurt & local greens.",
      },
      premium: {
        monthly: 800,
        formatted: "NZ$800+ / mo",
        daily: "~NZ$26 / day",
        desc: "Premium quality: Grass-fed lamb, wild king salmon, organic produce & nuts.",
      },
    },
  },

  // --- Latin America ---
  {
    code: "BR",
    name: "Brazil",
    flag: "🇧🇷",
    region: "Latin America",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.73,
    defaultWeight: 73.0,
    currencyCode: "BRL",
    currencySymbol: "R$",
    budgetTiers: {
      budget: {
        monthly: 450,
        formatted: "R$ 450 / mo",
        daily: "~R$ 15 / day",
        desc: "Alimentos básicos brasileiros: Feijão, arroz integral, ovos, frango e legumes da feira.",
      },
      moderate: {
        monthly: 900,
        formatted: "R$ 900 / mo",
        daily: "~R$ 30 / day",
        desc: "Variedade nutritiva: Peito de frango, patinho moído, iogurte natural e frutas da estação.",
      },
      premium: {
        monthly: 1600,
        formatted: "R$ 1.600+ / mo",
        daily: "~R$ 53 / day",
        desc: "Superalimentos e carnes nobres: Salmão, castanhas do Pará, abacate e produtos orgânicos.",
      },
    },
  },
  {
    code: "AR",
    name: "Argentina",
    flag: "🇦🇷",
    region: "Latin America",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.75,
    defaultWeight: 75.0,
    currencyCode: "ARS",
    currencySymbol: "$",
    budgetTiers: {
      budget: {
        monthly: 120000,
        formatted: "$120.000 / mo",
        daily: "~$4.000 / day",
        desc: "Básicos rendidores: Legumbres, arroz, huevos, cortes magros y verduras de estación.",
      },
      moderate: {
        monthly: 240000,
        formatted: "$240.000 / mo",
        daily: "~$8.000 / day",
        desc: "Variedad saludable: Pechuga de pollo, lomo magro, yogur natural y frutas.",
      },
      premium: {
        monthly: 420000,
        formatted: "$420.000+ / mo",
        daily: "~$14.000 / day",
        desc: "Calidad superior: Pescados frescos, frutos secos, palta y productos orgánicos.",
      },
    },
  },
  {
    code: "CO",
    name: "Colombia",
    flag: "🇨🇴",
    region: "Latin America",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.7,
    defaultWeight: 69.0,
    currencyCode: "COP",
    currencySymbol: "$",
    budgetTiers: {
      budget: {
        monthly: 400000,
        formatted: "$400.000 / mo",
        daily: "~$13.000 / day",
        desc: "Básicos colombianos: Frijol, lentejas, arroz, huevos y verduras de plaza.",
      },
      moderate: {
        monthly: 800000,
        formatted: "$800.000 / mo",
        daily: "~$26.000 / day",
        desc: "Variedad saludable: Pechuga de pollo, pescado, aguacate y frutas frescas.",
      },
      premium: {
        monthly: 1500000,
        formatted: "$1.500.000+ / mo",
        daily: "~$50.000 / day",
        desc: "Alimentos premium: Salmón, frutos secos, quinua y productos orgánicos.",
      },
    },
  },

  // --- Middle East & Africa ---
  {
    code: "AE",
    name: "United Arab Emirates",
    flag: "🇦🇪",
    region: "Middle East",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.74,
    defaultWeight: 75.0,
    currencyCode: "AED",
    currencySymbol: "AED",
    budgetTiers: {
      budget: {
        monthly: 600,
        formatted: "AED 600 / mo",
        daily: "~AED 20 / day",
        desc: "Nutritious staples: Lentils, chickpeas, eggs, chicken breast & seasonal vegetables.",
      },
      moderate: {
        monthly: 1200,
        formatted: "AED 1,200 / mo",
        daily: "~AED 40 / day",
        desc: "Healthy balance: Fresh fish, Greek yogurt, chicken breast, berries & olive oil.",
      },
      premium: {
        monthly: 2200,
        formatted: "AED 2,200+ / mo",
        daily: "~AED 73 / day",
        desc: "Top superfoods: Organic salmon, grass-fed beef, avocados, nuts & imported produce.",
      },
    },
  },
  {
    code: "SA",
    name: "Saudi Arabia",
    flag: "🇸🇦",
    region: "Middle East",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.73,
    defaultWeight: 75.0,
    currencyCode: "SAR",
    currencySymbol: "SAR",
    budgetTiers: {
      budget: {
        monthly: 600,
        formatted: "SAR 600 / mo",
        daily: "~SAR 20 / day",
        desc: "Staple nutrition: Rice, lentils, eggs, chicken & fresh local vegetables.",
      },
      moderate: {
        monthly: 1200,
        formatted: "SAR 1,200 / mo",
        daily: "~SAR 40 / day",
        desc: "Balanced variety: Chicken breast, fresh fish, yogurt, labneh & fruits.",
      },
      premium: {
        monthly: 2200,
        formatted: "SAR 2,200+ / mo",
        daily: "~SAR 73 / day",
        desc: "Superfood quality: Organic meats, fresh salmon, olive oil, almonds & dates.",
      },
    },
  },
  {
    code: "ZA",
    name: "South Africa",
    flag: "🇿🇦",
    region: "Africa",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.74,
    defaultWeight: 73.0,
    currencyCode: "ZAR",
    currencySymbol: "R",
    budgetTiers: {
      budget: {
        monthly: 1500,
        formatted: "R1,500 / mo",
        daily: "~R50 / day",
        desc: "South African staples: Rolled oats, eggs, beans, pilchards & seasonal vegetables.",
      },
      moderate: {
        monthly: 3200,
        formatted: "R3,200 / mo",
        daily: "~R105 / day",
        desc: "Nutritious selection: Lean beef mince, chicken breasts, ostrich, yogurt & greens.",
      },
      premium: {
        monthly: 5500,
        formatted: "R5,500+ / mo",
        daily: "~R180 / day",
        desc: "Top quality: Fresh hake, salmon, grass-fed meats, avocados & raw nuts.",
      },
    },
  },
  {
    code: "NG",
    name: "Nigeria",
    flag: "🇳🇬",
    region: "Africa",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.71,
    defaultWeight: 68.0,
    currencyCode: "NGN",
    currencySymbol: "₦",
    budgetTiers: {
      budget: {
        monthly: 50000,
        formatted: "₦50,000 / mo",
        daily: "~₦1,650 / day",
        desc: "Affordable Nigerian staples: Beans, brown rice, eggs, mackerel & seasonal vegetables.",
      },
      moderate: {
        monthly: 100000,
        formatted: "₦100,000 / mo",
        daily: "~₦3,300 / day",
        desc: "Healthy variety: Chicken breast, fish, plantains, boiled eggs & fresh fruits.",
      },
      premium: {
        monthly: 190000,
        formatted: "₦190,000+ / mo",
        daily: "~₦6,300 / day",
        desc: "Top quality: Fresh seafood, lean beef, organic produce, avocados & nuts.",
      },
    },
  },

  // --- US Customary / Territories ---
  {
    code: "LR",
    name: "Liberia",
    flag: "🇱🇷",
    region: "Africa",
    measurementSystem: "imperial",
    weightUnit: "lbs",
    heightUnit: "ft_in",
    scaleUnit: "oz",
    defaultHeight: 1.7,
    defaultWeight: 68.0,
    currencyCode: "LRD",
    currencySymbol: "$",
    budgetTiers: {
      budget: {
        monthly: 120,
        formatted: "$120 / mo",
        daily: "~$4 / day",
        desc: "Staple nutrition: Rice, beans, cassava greens & eggs.",
      },
      moderate: {
        monthly: 240,
        formatted: "$240 / mo",
        daily: "~$8 / day",
        desc: "Healthy variety: Fish, poultry, beans, greens & fruits.",
      },
      premium: {
        monthly: 400,
        formatted: "$400+ / mo",
        daily: "~$13 / day",
        desc: "Fresh meats, seafood, imported produce & nuts.",
      },
    },
  },
  {
    code: "MM",
    name: "Myanmar",
    flag: "🇲🇲",
    region: "Southeast Asia",
    measurementSystem: "imperial",
    weightUnit: "lbs",
    heightUnit: "ft_in",
    scaleUnit: "oz",
    defaultHeight: 1.66,
    defaultWeight: 62.0,
    currencyCode: "MMK",
    currencySymbol: "K",
    budgetTiers: {
      budget: {
        monthly: 100000,
        formatted: "K 100,000 / mo",
        daily: "~K 3,300 / day",
        desc: "Traditional staples: Rice, lentils, eggs, tofu & seasonal greens.",
      },
      moderate: {
        monthly: 220000,
        formatted: "K 220,000 / mo",
        daily: "~K 7,300 / day",
        desc: "Balanced nutrition: Freshwater fish, chicken, eggs & vegetables.",
      },
      premium: {
        monthly: 400000,
        formatted: "K 400,000+ / mo",
        daily: "~K 13,300 / day",
        desc: "Fresh seafood, lean meats, nuts & imported produce.",
      },
    },
  },
];

/** Quick access map for O(1) lookups */
const COUNTRY_MAP = new Map<string, CountryInfo>(
  COUNTRIES.map((c) => [c.code.toUpperCase(), c]),
);

/**
 * Generates an emoji flag from any two-letter country code using regional indicator symbols.
 */
export function getFlagEmoji(countryCode: string): string {
  if (countryCode.length !== 2) return "🌐";
  return String.fromCodePoint(
    ...countryCode
      .toUpperCase()
      .split("")
      .map((c) => 0x1f1a5 + c.charCodeAt(0)),
  );
}

/**
 * Resolves country metadata for ANY country in the world.
 * If not in the curated list, uses Intl API and clean metric defaults.
 */
export function getCountryByCode(code: string): CountryInfo {
  const upper = (code || "US").toUpperCase();
  const existing = COUNTRY_MAP.get(upper);
  if (existing) return existing;

  // Dynamic fallback for any ISO country
  let countryName = upper;
  try {
    const displayNames = new Intl.DisplayNames(["en"], { type: "region" });
    countryName = displayNames.of(upper) ?? upper;
  } catch {
    // Keep uppercase code
  }

  const flag = getFlagEmoji(upper);

  return {
    code: upper,
    name: countryName,
    flag,
    region: "Global",
    measurementSystem: "metric",
    weightUnit: "kg",
    heightUnit: "cm",
    scaleUnit: "g",
    defaultHeight: 1.75,
    defaultWeight: 74.0,
    currencyCode: "USD",
    currencySymbol: "$",
    budgetTiers: {
      budget: {
        monthly: 150,
        formatted: "$150 / mo",
        daily: "~$5 / day",
        desc: "Affordable nutrient-dense staples: Lentils, grains, eggs, and seasonal vegetables.",
      },
      moderate: {
        monthly: 300,
        formatted: "$300 / mo",
        daily: "~$10 / day",
        desc: "Balanced variety: Chicken breast, fish, dairy/tofu, and fresh fruits.",
      },
      premium: {
        monthly: 500,
        formatted: "$500+ / mo",
        daily: "~$17 / day",
        desc: "Top superfoods: Fresh fish, avocados, nuts, and high-quality produce.",
      },
    },
  };
}

/**
 * Returns all supported countries sorted alphabetically by name.
 */
export function getAllCountries(): CountryInfo[] {
  return [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Timezone prefix / keyword to ISO country code mapping.
 * Used to accurately determine actual geographic location regardless of device language setting
 * (e.g. phones in India, Europe, or Asia set to "English (US)").
 */
const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  // South Asia
  "asia/kolkata": "IN",
  "asia/calcutta": "IN",
  "asia/colombo": "LK",
  "asia/kathmandu": "NP",
  "asia/dhaka": "BD",
  "asia/karachi": "PK",

  // East & Southeast Asia
  "asia/tokyo": "JP",
  "asia/seoul": "KR",
  "asia/shanghai": "CN",
  "asia/chongqing": "CN",
  "asia/urumqi": "CN",
  "asia/harbin": "CN",
  "asia/hong_kong": "HK",
  "asia/taipei": "TW",
  "asia/singapore": "SG",
  "asia/bangkok": "TH",
  "asia/jakarta": "ID",
  "asia/pontianak": "ID",
  "asia/makassar": "ID",
  "asia/jayapura": "ID",
  "asia/kuala_lumpur": "MY",
  "asia/kuching": "MY",
  "asia/manila": "PH",
  "asia/ho_chi_minh": "VN",
  "asia/saigon": "VN",

  // Middle East
  "asia/dubai": "AE",
  "asia/riyadh": "SA",
  "asia/doha": "QA",
  "asia/kuwait": "KW",
  "asia/muscat": "OM",
  "asia/bahrain": "BH",
  "asia/jerusalem": "IL",
  "asia/tel_aviv": "IL",
  "asia/amman": "JO",
  "asia/beirut": "LB",

  // Europe
  "europe/london": "GB",
  "europe/belfast": "GB",
  "europe/dublin": "IE",
  "europe/paris": "FR",
  "europe/berlin": "DE",
  "europe/busingen": "DE",
  "europe/rome": "IT",
  "europe/madrid": "ES",
  "atlantic/canary": "ES",
  "europe/amsterdam": "NL",
  "europe/brussels": "BE",
  "europe/vienna": "AT",
  "europe/zurich": "CH",
  "europe/stockholm": "SE",
  "europe/oslo": "NO",
  "europe/copenhagen": "DK",
  "europe/helsinki": "FI",
  "europe/warsaw": "PL",
  "europe/prague": "CZ",
  "europe/budapest": "HU",
  "europe/bucharest": "RO",
  "europe/athens": "GR",
  "europe/lisbon": "PT",
  "atlantic/madeira": "PT",
  "atlantic/azores": "PT",
  "europe/kyiv": "UA",
  "europe/kiev": "UA",
  "europe/istanbul": "TR",
  "europe/moscow": "RU",

  // Oceania
  "australia/sydney": "AU",
  "australia/melbourne": "AU",
  "australia/brisbane": "AU",
  "australia/perth": "AU",
  "australia/adelaide": "AU",
  "australia/darwin": "AU",
  "australia/hobart": "AU",
  "pacific/auckland": "NZ",
  "pacific/chatham": "NZ",

  // North America - Canada
  "america/toronto": "CA",
  "america/vancouver": "CA",
  "america/montreal": "CA",
  "america/edmonton": "CA",
  "america/winnipeg": "CA",
  "america/halifax": "CA",
  "america/st_johns": "CA",
  "america/regina": "CA",

  // North America - Mexico
  "america/mexico_city": "MX",
  "america/monterrey": "MX",
  "america/tijuana": "MX",
  "america/cancun": "MX",
  "america/merida": "MX",
  "america/chihuahua": "MX",
  "america/hermosillo": "MX",
  "america/mazatlan": "MX",

  // South America
  "america/sao_paulo": "BR",
  "america/manaus": "BR",
  "america/recife": "BR",
  "america/fortaleza": "BR",
  "america/belem": "BR",
  "america/cuiaba": "BR",
  "america/porto_velho": "BR",
  "america/boa_vista": "BR",
  "america/rio_branco": "BR",
  "america/maceio": "BR",
  "america/buenos_aires": "AR",
  "america/cordoba": "AR",
  "america/rosario": "AR",
  "america/mendoza": "AR",
  "america/santiago": "CL",
  "pacific/easter": "CL",
  "america/bogota": "CO",
  "america/lima": "PE",

  // Africa
  "africa/johannesburg": "ZA",
  "africa/cairo": "EG",
  "africa/lagos": "NG",
  "africa/nairobi": "KE",
  "africa/casablanca": "MA",

  // United States
  "america/new_york": "US",
  "america/chicago": "US",
  "america/denver": "US",
  "america/los_angeles": "US",
  "america/phoenix": "US",
  "america/detroit": "US",
  "america/anchorage": "US",
  "pacific/honolulu": "US",
  "america/boise": "US",
  "america/juneau": "US",
  "america/sitka": "US",
  "america/yakutat": "US",
  "america/nome": "US",
  "america/adak": "US",
  "america/menominee": "US",
  "america/metlakatla": "US",
};

/**
 * Automatically detects the user's country from device timezone, locales, and Intl APIs.
 * Prioritizes geographic timezone and offset over system display language packs
 * (preventing phones set to "English (US)" in India or Europe from mistakenly selecting US).
 */
export function detectUserCountry(): CountryInfo {
  let locales: Localization.Locale[] = [];
  try {
    locales = Localization.getLocales();
  } catch {
    locales = [];
  }
  const primary = locales.at(0);

  // 1. Timezone detection (most reliable indicator of actual device physical location)
  let timeZone = "";
  try {
    timeZone =
      Localization.getCalendars().at(0)?.timeZone ??
      Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timeZone = "";
  }

  const tz = timeZone.toLowerCase();
  let tzOffset = 0;
  try {
    tzOffset = new Date().getTimezoneOffset();
  } catch {
    tzOffset = 0;
  }

  // A. India-specific check:
  // UTC+5:30 (offset -330) is unique worldwide to India (and Sri Lanka).
  // Calcutta/Kolkata timezone or INR currency also unequivocally identify India.
  if (
    tzOffset === -330 ||
    tz.includes("calcutta") ||
    tz.includes("kolkata") ||
    primary?.currencyCode?.toUpperCase() === "INR" ||
    primary?.regionCode?.toUpperCase() === "IN"
  ) {
    return getCountryByCode("IN");
  }

  // B. Exact/prefix timezone lookup
  if (TIMEZONE_TO_COUNTRY[tz]) {
    return getCountryByCode(TIMEZONE_TO_COUNTRY[tz]);
  }

  for (const [tzPrefix, code] of Object.entries(TIMEZONE_TO_COUNTRY)) {
    if (tz.startsWith(tzPrefix)) {
      return getCountryByCode(code);
    }
  }

  // Additional US timezone patterns
  if (
    tz.startsWith("america/indiana") ||
    tz.startsWith("america/kentucky") ||
    tz.startsWith("america/north_dakota") ||
    tz.startsWith("us/")
  ) {
    return getCountryByCode("US");
  }

  if (tz.startsWith("australia/")) return getCountryByCode("AU");
  if (tz.startsWith("canada/")) return getCountryByCode("CA");
  if (tz.startsWith("brazil/")) return getCountryByCode("BR");
  if (tz.startsWith("mexico/")) return getCountryByCode("MX");

  // 2. Region Code check:
  // Non-US region codes from locale (e.g. GB, DE, FR, JP, CA, AU) are very trustworthy.
  // "US" region code is often just the default language pack (en_US) on devices worldwide;
  // only trust "US" if the timezone is in the Americas (tz starts with "america/" or offset > 0).
  const regionCode = (primary?.regionCode ?? "").toUpperCase();
  if (regionCode.length === 2) {
    if (regionCode !== "US") {
      return getCountryByCode(regionCode);
    } else if (
      tz.startsWith("america/") ||
      tz.startsWith("us/") ||
      tzOffset > 0
    ) {
      return getCountryByCode("US");
    }
  }

  // 3. Currency-based detection fallback
  const currency = (primary?.currencyCode ?? "").toUpperCase();
  if (currency === "INR") return getCountryByCode("IN");
  if (currency === "USD" && (tz.startsWith("america/") || tzOffset > 0))
    return getCountryByCode("US");
  if (currency === "GBP") return getCountryByCode("GB");
  if (currency === "CAD") return getCountryByCode("CA");
  if (currency === "AUD") return getCountryByCode("AU");
  if (currency === "EUR") return getCountryByCode("DE");
  if (currency === "JPY") return getCountryByCode("JP");

  // 4. Device measurement system check
  if (
    primary?.measurementSystem === "us" &&
    (tz.startsWith("america/") || tzOffset > 0)
  ) {
    return getCountryByCode("US");
  }

  // 5. If timezone offset is in Asia / Eastern hemisphere (+4 to +12 hours, offset -240 to -720)
  if (tzOffset <= -240 && tzOffset >= -720) {
    return getCountryByCode("IN");
  }

  // Default international fallback
  return getCountryByCode("US");
}
