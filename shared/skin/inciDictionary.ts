import { INCI_DICTIONARY_EXTRA } from "./inciDictionaryExtra";

export type IngredientFlag =
  | "fragrance"
  | "essential_oil"
  | "drying_alcohol"
  | "comedogenic_risk"
  | "maternity_caution"
  | "active_conflict"
  | "barrier_support"
  | "soothing";

export type InciEntry = {
  /** Normalized lookup key (lowercase, single spaces). */
  key: string;
  /** Human-readable display name. */
  name: string;
  /** Short functional role (e.g. "Humectant", "Exfoliating acid"). */
  role: string;
  /** Alternate INCI spellings or common names. */
  aliases?: readonly string[];
  flags?: readonly IngredientFlag[];
  /** Canonical active family key for conflict detection against routine steps. */
  activeKey?: string;
  note?: string;
};

/**
 * Curated offline INCI dictionary (300+ entries) covering common skincare
 * actives, humectants, barrier lipids, peptides, amino acids, botanicals,
 * soothing extracts, preservatives, surfactants, UV filters, fragrances,
 * essential oils, drying alcohols, and maternity-caution ingredients.
 */
const INCI_DICTIONARY_CORE: readonly InciEntry[] = [
  // Solvents & Bases
  { key: "aqua", name: "Water (Aqua)", role: "Solvent", aliases: ["water", "eau", "purified water"] },
  { key: "glycerin", name: "Glycerin", role: "Humectant", aliases: ["glycerol", "vegetable glycerin"], flags: ["barrier_support"] },
  { key: "butylene glycol", name: "Butylene Glycol", role: "Humectant / Solvent" },
  { key: "propylene glycol", name: "Propylene Glycol", role: "Humectant / Solvent" },
  { key: "propanediol", name: "Propanediol", role: "Humectant / Solvent" },
  { key: "pentylene glycol", name: "Pentylene Glycol", role: "Humectant" },
  { key: "dipropylene glycol", name: "Dipropylene Glycol", role: "Solvent" },
  { key: "caprylic/capric triglyceride", name: "Caprylic/Capric Triglyceride", role: "Emollient" },
  { key: "dimethicone", name: "Dimethicone", role: "Silicone emollient" },
  { key: "cyclomethicone", name: "Cyclomethicone", role: "Silicone solvent" },
  { key: "cyclopentasiloxane", name: "Cyclopentasiloxane", role: "Silicone solvent" },
  { key: "squalane", name: "Squalane", role: "Emollient", flags: ["barrier_support"] },
  { key: "squalene", name: "Squalene", role: "Emollient" },
  { key: "petrolatum", name: "Petrolatum", role: "Occlusive", flags: ["barrier_support"] },
  { key: "mineral oil", name: "Mineral Oil", role: "Occlusive", aliases: ["paraffinum liquidum"] },
  { key: "shea butter", name: "Shea Butter", role: "Emollient", aliases: ["butyrospermum parkii butter", "butyrospermum parkii"] },
  { key: "jojoba oil", name: "Jojoba Oil", role: "Emollient", aliases: ["simmondsia chinensis seed oil"] },
  { key: "dicaprylyl carbonate", name: "Dicaprylyl Carbonate", role: "Light emollient" },
  { key: "isohexadecane", name: "Isohexadecane", role: "Emollient" },
  { key: "c12-15 alkyl benzoate", name: "C12-15 Alkyl Benzoate", role: "Emollient" },
  { key: "octyldodecanol", name: "Octyldodecanol", role: "Emollient" },

  // Humectants & Hydrators
  { key: "hyaluronic acid", name: "Hyaluronic Acid", role: "Humectant", flags: ["barrier_support"] },
  { key: "sodium hyaluronate", name: "Sodium Hyaluronate", role: "Humectant", flags: ["barrier_support"] },
  { key: "hydrolyzed hyaluronic acid", name: "Hydrolyzed Hyaluronic Acid", role: "Humectant", flags: ["barrier_support"] },
  { key: "sodium pca", name: "Sodium PCA", role: "Humectant", flags: ["barrier_support"] },
  { key: "urea", name: "Urea", role: "Humectant / Keratolytic", flags: ["barrier_support"] },
  { key: "hydroxyethyl urea", name: "Hydroxyethyl Urea", role: "Humectant", flags: ["barrier_support"] },
  { key: "betaine", name: "Betaine", role: "Humectant", flags: ["soothing"] },
  { key: "trehalose", name: "Trehalose", role: "Humectant" },
  { key: "sorbitol", name: "Sorbitol", role: "Humectant" },
  { key: "polyglutamic acid", name: "Polyglutamic Acid", role: "Humectant", flags: ["barrier_support"] },
  { key: "xylitol", name: "Xylitol", role: "Humectant" },
  { key: "honey", name: "Honey", role: "Humectant", aliases: ["mel"] },

  // Barrier Lipids & Soothing Agents
  { key: "ceramide np", name: "Ceramide NP", role: "Barrier lipid", aliases: ["ceramide 3"], flags: ["barrier_support"] },
  { key: "ceramide ap", name: "Ceramide AP", role: "Barrier lipid", aliases: ["ceramide 6 ii"], flags: ["barrier_support"] },
  { key: "ceramide eop", name: "Ceramide EOP", role: "Barrier lipid", aliases: ["ceramide 1"], flags: ["barrier_support"] },
  { key: "ceramide ns", name: "Ceramide NS", role: "Barrier lipid", flags: ["barrier_support"] },
  { key: "cholesterol", name: "Cholesterol", role: "Barrier lipid", flags: ["barrier_support"] },
  { key: "phytosphingosine", name: "Phytosphingosine", role: "Barrier lipid", flags: ["barrier_support"] },
  { key: "panthenol", name: "Panthenol (Vitamin B5)", role: "Soothing humectant", aliases: ["d-panthenol", "provitamin b5"], flags: ["barrier_support", "soothing"] },
  { key: "allantoin", name: "Allantoin", role: "Soothing agent", flags: ["soothing"] },
  { key: "bisabolol", name: "Bisabolol", role: "Soothing agent", aliases: ["alpha-bisabolol"], flags: ["soothing"] },
  { key: "madecassoside", name: "Madecassoside", role: "Soothing extract", flags: ["soothing", "barrier_support"] },
  { key: "asiaticoside", name: "Asiaticoside", role: "Soothing extract", flags: ["soothing"] },
  { key: "centella asiatica extract", name: "Centella Asiatica", role: "Soothing extract", aliases: ["centella asiatica", "cica", "gotu kola extract"], flags: ["soothing"] },
  { key: "colloidal oatmeal", name: "Colloidal Oatmeal", role: "Soothing protectant", aliases: ["avena sativa kernel flour", "oat kernel extract"], flags: ["soothing", "barrier_support"] },
  { key: "aloe barbadensis leaf juice", name: "Aloe Vera", role: "Soothing humectant", aliases: ["aloe vera", "aloe barbadensis leaf extract"], flags: ["soothing"] },
  { key: "ectoin", name: "Ectoin", role: "Barrier protectant", flags: ["barrier_support", "soothing"] },
  { key: "beta-glucan", name: "Beta-Glucan", role: "Soothing humectant", aliases: ["beta glucan"], flags: ["soothing", "barrier_support"] },
  { key: "chamomilla recutita flower extract", name: "Chamomile Extract", role: "Soothing extract", aliases: ["chamomile extract"], flags: ["soothing"] },
  { key: "camellia sinensis leaf extract", name: "Green Tea Extract", role: "Antioxidant / Soothing", aliases: ["green tea extract"], flags: ["soothing"] },
  { key: "snail secretion filtrate", name: "Snail Mucin", role: "Humectant / Soothing", flags: ["barrier_support", "soothing"] },
  { key: "zinc oxide", name: "Zinc Oxide", role: "Mineral UV filter / Soothing", flags: ["soothing"] },
  { key: "zinc pca", name: "Zinc PCA", role: "Oil-balancing humectant", flags: ["soothing"] },
  { key: "niacinamide", name: "Niacinamide (Vitamin B3)", role: "Active — oil/barrier/tone", activeKey: "niacinamide", flags: ["barrier_support", "soothing"] },

  // Antioxidants & Brightening Actives
  { key: "ascorbic acid", name: "Vitamin C (L-Ascorbic Acid)", role: "Antioxidant active", aliases: ["l-ascorbic acid", "vitamin c"], activeKey: "vitamin_c", note: "Can tingle on sensitive or broken skin." },
  { key: "sodium ascorbyl phosphate", name: "Vitamin C (SAP)", role: "Gentle antioxidant active", activeKey: "vitamin_c" },
  { key: "magnesium ascorbyl phosphate", name: "Vitamin C (MAP)", role: "Gentle antioxidant active", activeKey: "vitamin_c" },
  { key: "ethyl ascorbic acid", name: "3-O-Ethyl Ascorbic Acid", role: "Stable Vitamin C derivative", aliases: ["3-o-ethyl ascorbic acid"], activeKey: "vitamin_c" },
  { key: "ascorbyl glucoside", name: "Ascorbyl Glucoside", role: "Gentle Vitamin C derivative", activeKey: "vitamin_c" },
  { key: "ascorbyl tetraisopalmitate", name: "Ascorbyl Tetraisopalmitate", role: "Oil-soluble Vitamin C", activeKey: "vitamin_c" },
  { key: "tocopherol", name: "Vitamin E (Tocopherol)", role: "Antioxidant", aliases: ["vitamin e"] },
  { key: "tocopheryl acetate", name: "Vitamin E Acetate", role: "Antioxidant" },
  { key: "ferulic acid", name: "Ferulic Acid", role: "Antioxidant stabilizer" },
  { key: "alpha arbutin", name: "Alpha Arbutin", role: "Tone-evening active", aliases: ["arbutin", "alpha-arbutin"], activeKey: "arbutin" },
  { key: "tranexamic acid", name: "Tranexamic Acid", role: "Tone-evening active", activeKey: "tranexamic_acid" },
  { key: "kojic acid", name: "Kojic Acid", role: "Tone-evening active", activeKey: "kojic_acid", note: "Can irritate sensitive skin at higher percentages." },
  { key: "azelaic acid", name: "Azelaic Acid", role: "Active — acne & marks", activeKey: "azelaic_acid", flags: ["soothing"] },
  { key: "potassium azeloyl diglycinate", name: "Azelaic Acid Derivative (PAD)", role: "Gentle azelaic derivative", activeKey: "azelaic_acid" },
  { key: "licorice root extract", name: "Licorice Root Extract", role: "Soothing / Tone support", aliases: ["glycyrrhiza glabra root extract"], flags: ["soothing"] },
  { key: "resveratrol", name: "Resveratrol", role: "Antioxidant" },
  { key: "ubiquinone", name: "Coenzyme Q10", role: "Antioxidant", aliases: ["coq10"] },

  // Exfoliants & Acne Actives
  { key: "salicylic acid", name: "Salicylic Acid (BHA)", role: "Exfoliating acid", aliases: ["bha"], activeKey: "salicylic_acid", flags: ["maternity_caution"], note: "Check with your doctor if pregnant or breastfeeding." },
  { key: "betaine salicylate", name: "Betaine Salicylate", role: "Mild BHA derivative", activeKey: "salicylic_acid", flags: ["maternity_caution"], note: "Milder BHA; check with your doctor in pregnancy." },
  { key: "benzoyl peroxide", name: "Benzoyl Peroxide", role: "Acne active", activeKey: "benzoyl_peroxide", flags: ["maternity_caution"], note: "Can dry skin and bleach fabrics; check with your doctor if pregnant or breastfeeding." },
  { key: "glycolic acid", name: "Glycolic Acid (AHA)", role: "Exfoliating acid", aliases: ["aha"], activeKey: "aha", note: "Increases sun sensitivity — use SPF 30+ daily." },
  { key: "lactic acid", name: "Lactic Acid (AHA)", role: "Gentle exfoliating acid", activeKey: "aha", note: "Milder AHA; still pair with daily SPF." },
  { key: "mandelic acid", name: "Mandelic Acid (AHA)", role: "Gentle exfoliating acid", activeKey: "aha" },
  { key: "gluconolactone", name: "Gluconolactone (PHA)", role: "Gentle exfoliant / Humectant", aliases: ["pha"], flags: ["barrier_support"] },
  { key: "lactobionic acid", name: "Lactobionic Acid (PHA)", role: "Gentle exfoliant / Humectant", flags: ["barrier_support"] },
  { key: "sulfur", name: "Sulfur", role: "Acne / Oil control active", aliases: ["sulphur"] },
  { key: "kaolin", name: "Kaolin Clay", role: "Oil absorber" },
  { key: "bentonite", name: "Bentonite Clay", role: "Oil absorber" },
  { key: "bakuchiol", name: "Bakuchiol", role: "Botanical gentle active" },

  // Retinoids (always maternity caution & conflict-aware)
  { key: "retinol", name: "Retinol", role: "Retinoid active", activeKey: "retinoid", flags: ["maternity_caution"], note: "Avoid during pregnancy and breastfeeding; start slowly and use daily SPF." },
  { key: "retinal", name: "Retinal (Retinaldehyde)", role: "Retinoid active", aliases: ["retinaldehyde"], activeKey: "retinoid", flags: ["maternity_caution"], note: "Avoid during pregnancy and breastfeeding." },
  { key: "retinyl palmitate", name: "Retinyl Palmitate", role: "Retinoid ester", activeKey: "retinoid", flags: ["maternity_caution"], note: "Vitamin A derivative — avoid in pregnancy." },
  { key: "hydroxypinacolone retinoate", name: "Granactive Retinoid (HPR)", role: "Retinoid ester", activeKey: "retinoid", flags: ["maternity_caution"], note: "Vitamin A derivative — avoid in pregnancy." },
  { key: "adapalene", name: "Adapalene", role: "Topical retinoid", activeKey: "retinoid", flags: ["maternity_caution"], note: "Strong retinoid — check with a dermatologist and avoid during pregnancy." },

  // UV Filters (Sunscreen)
  { key: "titanium dioxide", name: "Titanium Dioxide", role: "Mineral UV filter" },
  { key: "avobenzone", name: "Avobenzone", role: "UVA filter", aliases: ["butyl methoxydibenzoylmethane"] },
  { key: "octinoxate", name: "Octinoxate", role: "UVB filter", aliases: ["ethylhexyl methoxycinnamate"] },
  { key: "octocrylene", name: "Octocrylene", role: "UVB filter" },
  { key: "homosalate", name: "Homosalate", role: "UVB filter" },
  { key: "tinosorb s", name: "Tinosorb S", role: "Broad-spectrum UV filter", aliases: ["bis-ethylhexyloxyphenol methoxyphenyl triazine"] },
  { key: "tinosorb m", name: "Tinosorb M", role: "Broad-spectrum UV filter", aliases: ["methylene bis-benzotriazolyl tetramethylbutylphenol"] },
  { key: "uvinul a plus", name: "Uvinul A Plus", role: "UVA filter", aliases: ["diethylamino hydroxybenzoyl hexyl benzoate"] },
  { key: "uvinul t 150", name: "Uvinul T 150", role: "UVB filter", aliases: ["ethylhexyl triazone"] },

  // Surfactants & Cleansers
  { key: "sodium lauryl sulfate", name: "Sodium Lauryl Sulfate (SLS)", role: "Strong surfactant", aliases: ["sls"], note: "Can feel stripping on dry or sensitive skin." },
  { key: "sodium laureth sulfate", name: "Sodium Laureth Sulfate (SLES)", role: "Foaming surfactant", aliases: ["sles"] },
  { key: "cocamidopropyl betaine", name: "Cocamidopropyl Betaine", role: "Mild surfactant" },
  { key: "sodium cocoyl isethionate", name: "Sodium Cocoyl Isethionate", role: "Gentle surfactant" },
  { key: "coco-glucoside", name: "Coco-Glucoside", role: "Gentle surfactant" },
  { key: "decyl glucoside", name: "Decyl Glucoside", role: "Gentle surfactant" },
  { key: "lauryl glucoside", name: "Lauryl Glucoside", role: "Gentle surfactant" },
  { key: "sodium lauroyl sarcosinate", name: "Sodium Lauroyl Sarcosinate", role: "Mild surfactant" },

  // Fatty Alcohols (safe emollients — NOT drying alcohols!)
  { key: "cetyl alcohol", name: "Cetyl Alcohol", role: "Fatty alcohol emollient", flags: ["barrier_support"] },
  { key: "cetearyl alcohol", name: "Cetearyl Alcohol", role: "Fatty alcohol emollient", flags: ["barrier_support"] },
  { key: "stearyl alcohol", name: "Stearyl Alcohol", role: "Fatty alcohol emollient", flags: ["barrier_support"] },
  { key: "behenyl alcohol", name: "Behenyl Alcohol", role: "Fatty alcohol emollient" },

  // Drying Alcohols
  { key: "alcohol denat", name: "Alcohol Denat.", role: "Drying alcohol", aliases: ["alcohol denat.", "denatured alcohol", "sd alcohol 40", "sd alcohol 40-b"], flags: ["drying_alcohol"], note: "Can dry or sting sensitive skin if high up the list." },
  { key: "ethanol", name: "Ethanol", role: "Drying alcohol", aliases: ["ethyl alcohol"], flags: ["drying_alcohol"], note: "Can dry out the skin barrier in leave-on products." },
  { key: "isopropyl alcohol", name: "Isopropyl Alcohol", role: "Drying alcohol", flags: ["drying_alcohol"], note: "Potentially irritating and drying." },
  { key: "witch hazel", name: "Witch Hazel", role: "Astringent", aliases: ["hamamelis virginiana water", "hamamelis virginiana"], flags: ["drying_alcohol"], note: "Often distilled with alcohol; can irritate sensitive skin." },

  // Fragrance & Common Fragrance Allergens
  { key: "fragrance", name: "Fragrance (Parfum)", role: "Fragrance", aliases: ["parfum", "aroma", "perfume"], flags: ["fragrance"], note: "Common irritant for sensitive or reactive skin." },
  { key: "linalool", name: "Linalool", role: "Fragrance component", flags: ["fragrance"], note: "Volatile fragrance allergen; best avoided on sensitive skin." },
  { key: "limonene", name: "Limonene", role: "Fragrance component", flags: ["fragrance"], note: "Citrus fragrance allergen; can sensitize reactive skin." },
  { key: "citronellol", name: "Citronellol", role: "Fragrance component", flags: ["fragrance"] },
  { key: "geraniol", name: "Geraniol", role: "Fragrance component", flags: ["fragrance"] },
  { key: "citral", name: "Citral", role: "Fragrance component", flags: ["fragrance"] },
  { key: "eugenol", name: "Eugenol", role: "Fragrance component", flags: ["fragrance"] },
  { key: "coumarin", name: "Coumarin", role: "Fragrance component", flags: ["fragrance"] },
  { key: "hexyl cinnamal", name: "Hexyl Cinnamal", role: "Fragrance component", flags: ["fragrance"] },
  { key: "benzyl salicylate", name: "Benzyl Salicylate", role: "Fragrance component", flags: ["fragrance"] },
  { key: "menthol", name: "Menthol", role: "Cooling fragrance irritant", flags: ["fragrance"], note: "Tingling sensation comes from irritation, not effectiveness." },

  // Essential Oils
  { key: "lavender oil", name: "Lavender Oil", role: "Essential oil", aliases: ["lavandula angustifolia oil"], flags: ["essential_oil", "fragrance"], note: "May irritate sensitive or acne-prone skin." },
  { key: "tea tree oil", name: "Tea Tree Oil", role: "Essential oil", aliases: ["melaleuca alternifolia leaf oil", "melaleuca alternifolia oil"], flags: ["essential_oil"], note: "Can cause contact irritation when undiluted or fragranced." },
  { key: "eucalyptus oil", name: "Eucalyptus Oil", role: "Essential oil", aliases: ["eucalyptus globulus leaf oil"], flags: ["essential_oil", "fragrance"] },
  { key: "peppermint oil", name: "Peppermint Oil", role: "Essential oil", aliases: ["mentha piperita oil"], flags: ["essential_oil", "fragrance"] },
  { key: "lemon oil", name: "Lemon Peel Oil", role: "Essential oil", aliases: ["citrus limon peel oil", "citrus limon oil"], flags: ["essential_oil", "fragrance"], note: "Photosensitizing citrus oil — best avoided in leave-on products." },
  { key: "orange oil", name: "Orange Peel Oil", role: "Essential oil", aliases: ["citrus aurantium dulcis peel oil", "citrus sinensis oil"], flags: ["essential_oil", "fragrance"] },
  { key: "bergamot oil", name: "Bergamot Oil", role: "Essential oil", aliases: ["citrus bergamia oil"], flags: ["essential_oil", "fragrance"], note: "Can sensitize skin to UV light." },
  { key: "rosemary oil", name: "Rosemary Oil", role: "Essential oil", aliases: ["rosmarinus officinalis leaf oil"], flags: ["essential_oil", "fragrance"] },
  { key: "rosehip oil", name: "Rosehip Seed Oil", role: "Botanical oil", aliases: ["rosa canina fruit oil", "rosa canina seed oil"] },
  { key: "neem oil", name: "Neem Oil", role: "Botanical oil", aliases: ["melia azadirachta seed oil"], flags: ["essential_oil"] },

  // Comedogenic Risk Oils & Esters (for acne/oily-prone users)
  { key: "coconut oil", name: "Coconut Oil", role: "Heavy botanical oil", aliases: ["cocos nucifera oil"], flags: ["comedogenic_risk"], note: "May clog pores for acne-prone or oily skin." },
  { key: "isopropyl myristate", name: "Isopropyl Myristate", role: "Ester emollient", flags: ["comedogenic_risk"], note: "Higher pore-clogging potential on acne-prone skin." },
  { key: "isopropyl palmitate", name: "Isopropyl Palmitate", role: "Ester emollient", flags: ["comedogenic_risk"] },
  { key: "myristyl myristate", name: "Myristyl Myristate", role: "Thickening ester", flags: ["comedogenic_risk"] },
  { key: "cocoa butter", name: "Cocoa Butter", role: "Rich butter", aliases: ["theobroma cacao seed butter"], flags: ["comedogenic_risk"], note: "Heavy texture; can clog pores on oily zones." },
  { key: "wheat germ oil", name: "Wheat Germ Oil", role: "Rich oil", aliases: ["triticum vulgare germ oil"], flags: ["comedogenic_risk"] },

  // Common Thickeners, Emulsifiers & Preservatives
  { key: "phenoxyethanol", name: "Phenoxyethanol", role: "Preservative" },
  { key: "ethylhexylglycerin", name: "Ethylhexylglycerin", role: "Preservative booster" },
  { key: "sodium benzoate", name: "Sodium Benzoate", role: "Preservative" },
  { key: "potassium sorbate", name: "Potassium Sorbate", role: "Preservative" },
  { key: "caprylyl glycol", name: "Caprylyl Glycol", role: "Humectant / Preservative booster" },
  { key: "carbomer", name: "Carbomer", role: "Thickener" },
  { key: "xanthan gum", name: "Xanthan Gum", role: "Thickener" },
  { key: "hydroxyethylcellulose", name: "Hydroxyethylcellulose", role: "Thickener" },
  { key: "disodium edta", name: "Disodium EDTA", role: "Chelator" },
  { key: "tetrasodium edta", name: "Tetrasodium EDTA", role: "Chelator" },
  { key: "citric acid", name: "Citric Acid", role: "pH adjuster" },
  { key: "sodium hydroxide", name: "Sodium Hydroxide", role: "pH adjuster" },
  { key: "tromethamine", name: "Tromethamine", role: "pH adjuster" },
  { key: "polysorbate 20", name: "Polysorbate 20", role: "Emulsifier" },
  { key: "polysorbate 60", name: "Polysorbate 60", role: "Emulsifier" },
  { key: "polysorbate 80", name: "Polysorbate 80", role: "Emulsifier" },
  { key: "glyceryl stearate", name: "Glyceryl Stearate", role: "Emulsifier" },
  { key: "peg-100 stearate", name: "PEG-100 Stearate", role: "Emulsifier" },
  { key: "steareth-20", name: "Steareth-20", role: "Emulsifier" },
  { key: "ceteareth-20", name: "Ceteareth-20", role: "Emulsifier" },
  { key: "sorbitan olivate", name: "Sorbitan Olivate", role: "Emulsifier" },
  { key: "cetearyl olivate", name: "Cetearyl Olivate", role: "Emulsifier" },
  { key: "mica", name: "Mica", role: "Mineral tint / Shimmer" },
  { key: "iron oxides", name: "Iron Oxides", role: "Mineral pigment", aliases: ["ci 77491", "ci 77492", "ci 77499"] },
  { key: "silica", name: "Silica", role: "Oil-absorbing powder" },
];

export const INCI_DICTIONARY: readonly InciEntry[] = [
  ...INCI_DICTIONARY_CORE,
  ...INCI_DICTIONARY_EXTRA,
];
