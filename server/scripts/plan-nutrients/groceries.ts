/**
 * What to buy for each recipe ingredient (recipes.ts): a shopper's name, the
 * aisle, and how many grams to buy per gram in the served food. Cooked
 * grains and pulses shrink back to dry weight (cooked rice is ~35% dry rice);
 * cooked meat and fish grow back to raw weight. `build.ts` turns this into
 * `FOOD_GROCERIES` for the shopping list (ISS-037) and fails on an
 * ingredient missing here.
 *
 * Ingredients that share a name are summed on the list ("Onions" from every
 * curry). `null`: not bought (cooking water).
 */
import type { FoodAisle } from "../../../shared/plans";

export type Grocery = { name: string; aisle: FoodAisle; /** grams to buy per gram served; 1 when left out */ raw?: number };

const veg = (name: string, raw = 1): Grocery => ({ name, aisle: "veg", raw });
const fruit = (name: string, raw = 1): Grocery => ({ name, aisle: "fruit", raw });
const protein = (name: string, raw = 1): Grocery => ({ name, aisle: "protein", raw });
const dairy = (name: string, raw = 1): Grocery => ({ name, aisle: "dairy", raw });
const grain = (name: string, raw = 1): Grocery => ({ name, aisle: "grain", raw });
const fat = (name: string): Grocery => ({ name, aisle: "fat" });
const other = (name: string, raw = 1): Grocery => ({ name, aisle: "other", raw });

/** Juice is ~40% of a lemon; boiled spinach is a third of the raw leaves. Dry pulses swell ~2.5x when boiled; dry rice ~2.9x; meat loses ~25% cooking. */
const PULSE = 0.4;
const RICE = 0.35;
const MEAT = 1.35;
const FISH = 1.3;

export const GROCERIES: Record<string, Grocery | null> = {
  water: null,

  // Grains and flours
  "Rice, white, long-grain, regular, unenriched, cooked without salt": grain("Rice", RICE),
  "Rice, white, long-grain, regular, raw, unenriched": grain("Rice"),
  "Rice, brown, long-grain, cooked (Includes foods for USDA's Food Distribution Program)": grain("Brown rice", 0.4),
  "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)": grain("Atta (whole wheat flour)"),
  "Bread, whole-wheat, commercially prepared": grain("Whole wheat bread"),
  "Bread, pita, whole-wheat": grain("Whole wheat pita"),
  "Cereals, oats, regular and quick, not fortified, dry": grain("Oats"),
  "Millet flour": grain("Millet flour (bajra / ragi)"),
  "Sorghum flour, whole-grain": grain("Jowar flour"),
  "Semolina, unenriched": grain("Sooji (semolina)"),
  "Quinoa, cooked": grain("Quinoa", RICE),
  "Bulgur, cooked": grain("Bulgur / dalia", RICE),
  "Spelt, cooked": grain("Spelt", 0.4),
  "Noodles, japanese, soba, cooked": grain("Soba noodles", 0.4),
  "Tortillas, ready-to-bake or -fry, corn, without added salt": grain("Corn tortillas"),
  "Chickpea flour (besan)": grain("Besan (gram flour)"),
  "Soy flour, defatted": grain("Soy flour"),
  "Tapioca, pearl, dry": grain("Sabudana (tapioca pearls)"),
  "Buckwheat flour, whole-groat": grain("Kuttu atta (buckwheat flour)"),
  "Amaranth grain, uncooked": grain("Rajgira atta (amaranth flour)"),

  // Pulses, soy, eggs, meat, fish
  "Lentils, mature seeds, cooked, boiled, without salt": protein("Masoor dal", PULSE),
  "Pigeon peas (red gram), mature seeds, cooked, boiled, without salt": protein("Toor / arhar dal", PULSE),
  "Mung beans, mature seeds, cooked, boiled, without salt": protein("Moong dal", PULSE),
  "Mung beans, mature seeds, raw": protein("Moong dal"),
  "Mung beans, mature seeds, sprouted, raw": protein("Moong sprouts"),
  "Mungo beans, mature seeds, raw": protein("Urad dal"),
  "Mothbeans, mature seeds, cooked, boiled, without salt": protein("Matki (moth beans)", PULSE),
  "Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt": protein("Kabuli chana", 0.45),
  "Beans, kidney, red, mature seeds, cooked, boiled, without salt": protein("Rajma", PULSE),
  "Beans, black, mature seeds, cooked, boiled, without salt": protein("Black beans", PULSE),
  "Beans, pinto, mature seeds, cooked, boiled, without salt": protein("Pinto beans", PULSE),
  "Broadbeans (fava beans), mature seeds, cooked, boiled, without salt": protein("Fava beans", PULSE),
  "Lupins, mature seeds, cooked, boiled, without salt": protein("Lupin beans", PULSE),
  "Hummus, home prepared": protein("Hummus"),
  "Edamame, frozen, prepared": protein("Edamame (frozen)"),
  "Soybeans, mature seeds, dry roasted": protein("Roasted soybeans"),
  "Tofu, raw, firm, prepared with calcium sulfate": protein("Firm tofu"),
  "Tofu, soft, prepared with calcium sulfate and magnesium chloride (nigari)": protein("Silken tofu"),
  "Tempeh, cooked": protein("Tempeh"),
  "Miso": other("Miso paste"),
  "Egg, whole, cooked, hard-boiled": protein("Eggs"),
  "Egg, white, raw, fresh": protein("Eggs (for whites)", 1.5),
  "Chicken, broilers or fryers, breast, meat only, cooked, roasted": protein("Chicken breast", MEAT),
  "Chicken, broilers or fryers, breast, meat only, cooked, stewed": protein("Chicken breast", MEAT),
  "Beef, flank, steak, separable lean only, trimmed to 0\" fat, choice, cooked, broiled": protein("Beef flank steak", MEAT),
  "Fish, carp, cooked, dry heat": protein("Rohu / katla (carp)", FISH),
  "Fish, mackerel, Atlantic, cooked, dry heat": protein("Mackerel (bangda)", FISH),
  "Fish, salmon, Atlantic, farmed, cooked, dry heat": protein("Salmon", FISH),
  "Fish, sardine, Atlantic, canned in oil, drained solids with bone": protein("Sardines (canned)"),
  "Fish, sea bass, mixed species, cooked, dry heat": protein("Sea bass (bhetki)", FISH),
  "Fish, tilapia, cooked, dry heat": protein("Tilapia", FISH),
  "Fish, tuna, light, canned in water, without salt, drained solids": protein("Tuna (canned)"),
  "Fish, tuna, yellowfin, fresh, cooked, dry heat": protein("Tuna", FISH),

  // Dairy
  "Milk, reduced fat, fluid, 2% milkfat, without added vitamin A and vitamin D": dairy("Toned milk"),
  "Soymilk, original and vanilla, with added calcium, vitamins A and D": dairy("Soy milk"),
  "Beverages, almond milk, unsweetened, shelf stable": dairy("Almond milk"),
  "Yogurt, plain, low fat": dairy("Curd (dahi)"),
  "Yogurt, plain, whole milk": dairy("Curd (dahi)"),
  "Yogurt, Greek, plain, nonfat (Includes foods for USDA's Food Distribution Program)": dairy("Greek yogurt / hung curd"),
  "Yogurt, Greek, plain, lowfat": dairy("Greek yogurt / hung curd"),
  "Yogurt, Greek, plain, whole milk": dairy("Greek yogurt / hung curd"),
  "Paneer (queso blanco, unsalted)": dairy("Paneer"),
  "Paneer, low-fat (cottage cheese, unsalted)": dairy("Low-fat paneer"),
  "Paneer, skimmed-milk (dry curd cottage cheese, unsalted)": dairy("Low-fat paneer"),
  "Cheese, white, queso blanco": dairy("Fresh white cheese"),
  "Cheese, cottage, lowfat, 2% milkfat": dairy("Cottage cheese"),
  "Cheese, feta": dairy("Feta"),
  "Cheese, mozzarella, whole milk, low moisture": dairy("Mozzarella"),
  "Cheese, ricotta, part skim milk": dairy("Ricotta"),

  // Oils, nuts, seeds
  "Oil, canola": fat("Cooking oil"),
  "Oil, peanut, salad or cooking": fat("Groundnut oil"),
  "Oil, mustard": fat("Mustard oil"),
  "Oil, olive, salad or cooking": fat("Olive oil"),
  "Oil, sesame, salad or cooking": fat("Sesame (til) oil"),
  "Oil, coconut": fat("Coconut oil"),
  "Butter, Clarified butter (ghee)": fat("Ghee"),
  "Nuts, almonds": fat("Almonds"),
  "Nuts, walnuts, english": fat("Walnuts"),
  "Nuts, pistachio nuts, dry roasted, without salt added": fat("Pistachios"),
  "Nuts, coconut meat, raw": fat("Fresh coconut"),
  "Nuts, coconut meat, dried (desiccated), not sweetened": fat("Desiccated coconut"),
  "Peanuts, all types, dry-roasted, without salt": fat("Peanuts"),
  "Peanut butter, smooth style, without salt": fat("Peanut butter"),
  "Seeds, chia seeds, dried": fat("Chia seeds"),
  "Seeds, flaxseed": fat("Flaxseeds (alsi)"),
  "Seeds, pumpkin and squash seed kernels, roasted, without salt": fat("Pumpkin seeds"),
  "Seeds, sesame seeds, whole, roasted and toasted": fat("Sesame seeds (til)"),
  "Seeds, sesame butter, tahini, from roasted and toasted kernels (most common type)": fat("Tahini"),
  "Seeds, lotus seeds, dried": other("Makhana (lotus seeds)"),
  "Avocados, raw, all commercial varieties": fruit("Avocado"),
  "Olives, ripe, canned (small-extra large)": other("Olives"),

  // Vegetables (cooked weight ≈ what to buy, after peeling and trimming)
  "Onions, raw": veg("Onions"),
  "Tomatoes, red, ripe, raw, year round average": veg("Tomatoes"),
  "Cucumber, with peel, raw": veg("Cucumber"),
  "Garlic, raw": veg("Garlic"),
  "Ginger root, raw": veg("Ginger"),
  "Coriander (cilantro) leaves, raw": veg("Coriander leaves"),
  "Spearmint, fresh": veg("Mint (pudina)"),
  "Peppers, jalapeno, raw": veg("Green chillies"),
  "Peppers, sweet, green, raw": veg("Capsicum"),
  "Peppers, sweet, red, raw": veg("Red capsicum"),
  "Carrots, raw": veg("Carrots"),
  "Carrots, cooked, boiled, drained, without salt": veg("Carrots"),
  "Cabbage, raw": veg("Cabbage"),
  "Cabbage, chinese (pak-choi), cooked, boiled, drained, without salt": veg("Pak choi"),
  "Cabbage, kimchi": other("Kimchi"),
  "Sauerkraut, canned, solids and liquids": other("Sauerkraut"),
  "Cauliflower, cooked, boiled, drained, without salt": veg("Cauliflower (gobhi)"),
  "Broccoli, cooked, boiled, drained, without salt": veg("Broccoli"),
  "Spinach, cooked, boiled, drained, without salt": veg("Spinach (palak)", 3),
  "Spinach, raw": veg("Spinach (palak)"),
  "Lettuce, green leaf, raw": veg("Lettuce"),
  "Peas, green, frozen, cooked, boiled, drained, without salt": veg("Green peas (frozen)"),
  "Beans, snap, green, cooked, boiled, drained, without salt": veg("French beans"),
  "Okra, cooked, boiled, drained, without salt": veg("Bhindi (okra)"),
  "Eggplant, cooked, boiled, drained, without salt": veg("Baingan (brinjal)"),
  "Drumstick pods, cooked, boiled, drained, without salt": veg("Drumsticks (moringa)"),
  "Gourd, white-flowered (calabash), cooked, boiled, drained, without salt": veg("Lauki (bottle gourd)"),
  "Gourd, dishcloth (towelgourd), cooked, boiled, drained, without salt": veg("Turai (ridge gourd)"),
  "Pumpkin, cooked, boiled, drained, without salt": veg("Pumpkin (kaddu)"),
  "Squash, summer, zucchini, includes skin, cooked, boiled, drained, without salt": veg("Zucchini"),
  "Potatoes, boiled, cooked without skin, flesh, without salt": veg("Potatoes"),
  "Sweet potato, cooked, boiled, without skin": veg("Sweet potato (shakarkandi)"),
  "Sweet potato, cooked, baked in skin, flesh, without salt": veg("Sweet potato (shakarkandi)"),
  "Beets, raw": veg("Beetroot"),
  "Turnips, raw": veg("Turnip (shalgam)"),
  "Asparagus, cooked, boiled, drained": veg("Asparagus"),
  "Mushrooms, shiitake, cooked, without salt": veg("Mushrooms"),
  "Nopales, cooked, without salt": veg("Nopales (cactus)"),
  "Plantains, green, boiled": veg("Raw banana"),
  "Seaweed, wakame, raw": other("Wakame seaweed"),
  "Seaweed, laver, raw": other("Nori seaweed"),

  // Fruit
  "Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)": fruit("Apples"),
  "Bananas, raw": fruit("Bananas"),
  "Plantains, yellow, raw": fruit("Plantains"),
  "Blueberries, raw": fruit("Blueberries"),
  "Raspberries, raw": fruit("Raspberries"),
  "Dates, medjool": fruit("Dates (khajoor)"),
  "Figs, raw": fruit("Figs (anjeer)"),
  "Grapes, red or green (European type, such as Thompson seedless), raw": fruit("Grapes"),
  "Guavas, common, raw": fruit("Guava"),
  "Mangos, raw": fruit("Mangoes"),
  "Oranges, raw, all commercial varieties": fruit("Oranges"),
  "Tangerines, (mandarin oranges), raw": fruit("Mandarins (santra)"),
  "Papayas, raw": fruit("Papaya"),
  "Pears, asian, raw": fruit("Pears"),
  "Persimmons, japanese, raw": fruit("Persimmons"),
  "Pomegranates, raw": fruit("Pomegranate (anar)"),
  "Lemon juice, raw": fruit("Lemons", 2.5),
  "Lime juice, raw": fruit("Limes", 2.5),
  "Tamarinds, raw": other("Tamarind (imli)"),

  // Pantry and drinks
  "Sugars, granulated": other("Sugar"),
  "Soy sauce made from soy and wheat (shoyu)": other("Soy sauce"),
  "Spices, cardamom": other("Elaichi (cardamom)"),
  "Spices, fenugreek seed": other("Methi seeds"),
  "Spices, mustard seed, ground": other("Mustard seeds (rai)"),
  "Beverages, coffee, brewed, espresso, restaurant-prepared": other("Coffee", 0.06),
  "Beverages, tea, black, brewed, prepared with tap water": other("Tea leaves", 0.01),
};
