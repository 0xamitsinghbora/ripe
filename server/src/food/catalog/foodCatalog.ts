/**
 * Visual food catalog for on-device zero-shot recognition.
 *
 * This is the label space CLIP matches a photo against. It is deliberately much
 * smaller than the USDA database: FDC has thousands of near-identical rows
 * ("chicken, broiler, breast, meat only, cooked, roasted" vs "chicken breast,
 * grilled") that are the same pixels, and asking an image model to choose
 * between them produces confident noise. So the catalog holds visually distinct
 * concepts, and each concept carries the USDA query that resolves its nutrients.
 *
 * - `label` is what CLIP sees, phrased as a person would describe the photo.
 * - `query` is what USDA searches for. Defaults to `label`.
 * - `grams` is the default portion when no scale reading is available.
 *
 * Adding a food is just adding a line here; embeddings rebuild automatically.
 */

export type CatalogEntry = {
  label: string;
  query?: string;
  grams?: number;
  /**
   * Extra phrasings of the same food, averaged into its embedding.
   *
   * One label is one point in CLIP space, and a single phrasing often sits far
   * from how a real photo reads. Averaging several descriptions of the same food
   * widens what it covers. Used mainly on foods that lost in device testing:
   * a carrot bundle matched "asparagus" until "a bunch of carrots with green
   * stalks" was added, because the photo is mostly green stalks.
   */
  aliases?: string[];
  /**
   * Whether this is a single ingredient or a composed dish.
   *
   * Ingredients are the preferred thing to photograph: a raw chicken breast or
   * a whole egg has one unambiguous USDA row and a weight the user can measure.
   * A cooked dish has neither.
   */
  kind?: "ingredient" | "dish";
  /**
   * Typical raw-ingredient breakdown for one `grams` serving of a dish.
   *
   * Lets a photo of an omelette or a curry still produce a usable estimate:
   * rather than hunting for a single FDC row for the finished dish, the dish is
   * decomposed into ingredients that do have reliable rows, and each is scaled
   * to the portion. Grams are raw/as-purchased weights and are approximations by
   * definition — a scanned ingredient always beats a decomposed dish.
   */
  components?: { query: string; grams: number }[];
};

export const FOOD_CATALOG: CatalogEntry[] = [
  // --- Raw ingredients (the preferred thing to scan) ------------------------
  //
  // Raw looks visually distinct from cooked — pink versus browned, translucent
  // versus set — so these coexist with their cooked counterparts rather than
  // competing with them, and they resolve to exact USDA rows.
  {
    label: "raw chicken breast",
    query: "chicken breast, raw",
    grams: 174,
    kind: "ingredient",
    aliases: ["uncooked pink chicken breast fillet"],
  },
  {
    label: "raw chicken thigh",
    query: "chicken thigh, raw",
    grams: 111,
    kind: "ingredient",
    aliases: ["uncooked chicken thigh with skin"],
  },
  {
    label: "raw egg",
    query: "egg, whole, raw",
    grams: 50,
    kind: "ingredient",
    aliases: ["a whole raw egg in its shell", "cracked raw egg with yellow yolk"],
  },
  {
    label: "raw ground beef",
    query: "ground beef, raw",
    grams: 113,
    kind: "ingredient",
    aliases: ["uncooked minced beef mince"],
  },
  {
    label: "raw steak",
    query: "beef steak, raw",
    grams: 220,
    kind: "ingredient",
    aliases: ["uncooked red beef steak cut"],
  },
  {
    label: "raw salmon fillet",
    query: "salmon, raw",
    grams: 170,
    kind: "ingredient",
    aliases: ["uncooked pink salmon fillet"],
  },
  {
    label: "raw white fish fillet",
    query: "fish fillet, raw",
    grams: 150,
    kind: "ingredient",
  },
  {
    label: "raw shrimp",
    query: "shrimp, raw",
    grams: 85,
    kind: "ingredient",
  },
  {
    label: "raw pork chop",
    query: "pork chop, raw",
    grams: 150,
    kind: "ingredient",
  },
  {
    label: "uncooked white rice",
    query: "rice, white, raw",
    grams: 90,
    kind: "ingredient",
    aliases: ["a pile of dry uncooked white rice grains"],
  },
  {
    label: "dry pasta",
    query: "pasta, dry, enriched",
    grams: 85,
    kind: "ingredient",
    aliases: ["uncooked dry pasta shapes"],
  },
  {
    label: "raw potato",
    query: "potato, raw",
    grams: 173,
    kind: "ingredient",
  },
  {
    label: "dry rolled oats",
    query: "oats, raw",
    grams: 40,
    kind: "ingredient",
  },
  {
    label: "dry lentils",
    query: "lentils, raw",
    grams: 50,
    kind: "ingredient",
  },

  // --- Eggs and breakfast ---------------------------------------------------
  { label: "fried egg", query: "egg, fried", grams: 46 },
  {
    label: "scrambled eggs",
    query: "egg, scrambled",
    grams: 100,
    aliases: [
      "fluffy yellow scrambled eggs on a plate",
      "soft scrambled egg curds",
    ],
  },
  { label: "boiled egg", query: "egg, hard boiled", grams: 50 },
  { label: "poached egg", query: "egg, poached", grams: 50 },
  {
    label: "omelette",
    query: "omelet",
    grams: 120,
    kind: "dish",
    components: [
      { query: "egg, whole, raw", grams: 100 },
      { query: "butter, salted", grams: 7 },
      { query: "cheese, cheddar", grams: 15 },
    ],
  },
  { label: "pancakes", query: "pancakes, plain", grams: 115 },
  { label: "waffles", query: "waffle, plain", grams: 105 },
  { label: "french toast", query: "french toast", grams: 130 },
  { label: "bowl of oatmeal", query: "oatmeal, cooked", grams: 234 },
  { label: "bowl of breakfast cereal with milk", query: "cereal, ready to eat", grams: 200 },
  { label: "granola", query: "granola", grams: 60 },
  { label: "yogurt with berries", query: "yogurt, plain, whole milk", grams: 200 },
  { label: "bacon strips", query: "bacon, cooked", grams: 24 },
  { label: "breakfast sausage links", query: "sausage, pork, cooked", grams: 90 },
  { label: "hash browns", query: "potatoes, hash brown", grams: 100 },

  // --- Bread and baked goods ------------------------------------------------
  { label: "slice of white bread", query: "bread, white", grams: 28 },
  { label: "slice of whole wheat bread", query: "bread, whole wheat", grams: 28 },
  { label: "slice of toast", query: "bread, white, toasted", grams: 28 },
  { label: "sourdough bread", query: "bread, sourdough", grams: 56 },
  { label: "baguette", query: "bread, french", grams: 60 },
  { label: "bagel", query: "bagel, plain", grams: 98 },
  { label: "english muffin", query: "english muffin", grams: 57 },
  { label: "croissant", query: "croissant, butter", grams: 57 },
  { label: "dinner roll", query: "roll, dinner", grams: 35 },
  { label: "pita bread", query: "bread, pita", grams: 60 },
  { label: "naan bread", query: "bread, naan", grams: 90 },
  {
    label: "flour tortilla",
    query: "tortilla, flour",
    grams: 45,
    aliases: [
      "a stack of thin round flour tortillas",
      "a flat soft wheat tortilla",
    ],
  },
  { label: "corn tortilla", query: "tortilla, corn", grams: 26 },
  { label: "crackers", query: "crackers, saltine", grams: 30 },
  { label: "pretzels", query: "pretzels, hard", grams: 30 },

  // --- Rice, pasta and grains ----------------------------------------------
  { label: "bowl of white rice", query: "rice, white, cooked", grams: 158 },
  { label: "bowl of brown rice", query: "rice, brown, cooked", grams: 195 },
  {
    label: "fried rice",
    query: "rice, fried",
    grams: 200,
    kind: "dish",
    components: [
      { query: "rice, white, raw", grams: 70 },
      { query: "egg, whole, raw", grams: 25 },
      { query: "oil, vegetable", grams: 12 },
      { query: "onions, raw", grams: 25 },
      { query: "peas, green, raw", grams: 25 },
    ],
  },
  {
    label: "plate of spaghetti with tomato sauce",
    query: "spaghetti with tomato sauce",
    grams: 250,
    kind: "dish",
    components: [
      { query: "pasta, dry, enriched", grams: 80 },
      { query: "sauce, tomato, canned", grams: 120 },
      { query: "oil, olive", grams: 8 },
      { query: "cheese, parmesan", grams: 10 },
    ],
  },
  {
    label: "plate of pasta",
    query: "pasta, cooked",
    grams: 140,
    aliases: [
      "a plate of long pasta strands",
      "cooked penne pasta shapes",
    ],
  },
  {
    label: "macaroni and cheese",
    query: "macaroni and cheese",
    grams: 200,
    kind: "dish",
    components: [
      { query: "pasta, dry, enriched", grams: 60 },
      { query: "cheese, cheddar", grams: 45 },
      { query: "milk, whole", grams: 50 },
      { query: "butter, salted", grams: 12 },
    ],
  },
  {
    label: "lasagna",
    query: "lasagna with meat",
    grams: 250,
    kind: "dish",
    components: [
      { query: "pasta, dry, enriched", grams: 45 },
      { query: "ground beef, raw", grams: 70 },
      { query: "tomatoes, red, raw", grams: 60 },
      { query: "cheese, mozzarella", grams: 35 },
      { query: "cheese, ricotta", grams: 40 },
    ],
  },
  { label: "noodles", query: "noodles, cooked", grams: 160 },
  { label: "ramen noodle soup", query: "ramen noodle soup", grams: 300 },
  { label: "couscous", query: "couscous, cooked", grams: 157 },
  { label: "quinoa", query: "quinoa, cooked", grams: 185 },
  { label: "bowl of porridge", query: "oatmeal, cooked", grams: 234 },

  // --- Poultry, meat and fish ----------------------------------------------
  { label: "grilled chicken breast", query: "chicken breast, grilled", grams: 172 },
  { label: "roast chicken", query: "chicken, roasted", grams: 150 },
  {
    label: "fried chicken",
    query: "chicken, fried, breaded",
    grams: 150,
    aliases: [
      "crispy fried chicken drumstick",
      "breaded fried chicken leg",
      "golden brown fried chicken piece",
    ],
  },
  { label: "chicken wings", query: "chicken wings", grams: 100 },
  { label: "chicken drumsticks", query: "chicken drumstick, roasted", grams: 140 },
  { label: "chicken nuggets", query: "chicken nuggets", grams: 96 },
  { label: "grilled steak", query: "beef steak, grilled", grams: 220 },
  { label: "roast beef", query: "beef, roasted", grams: 150 },
  { label: "ground beef", query: "ground beef, cooked", grams: 113 },
  // Queries deliberately avoid naming components ("with bun", "with crust").
  // Mentioning a component exempts it from the derivative penalty in
  // rankCandidates, which then happily resolves a burger to just its bun.
  {
    label: "hamburger",
    query: "hamburger, one patty, with condiments",
    grams: 200,
    kind: "dish",
    components: [
      { query: "ground beef, raw", grams: 115 },
      { query: "bread, white", grams: 60 },
      { query: "tomatoes, red, raw", grams: 20 },
      { query: "lettuce, raw", grams: 10 },
    ],
  },
  {
    label: "cheeseburger",
    query: "cheeseburger, one patty, with condiments",
    grams: 220,
    kind: "dish",
    components: [
      { query: "ground beef, raw", grams: 115 },
      { query: "bread, white", grams: 60 },
      { query: "cheese, cheddar", grams: 20 },
      { query: "tomatoes, red, raw", grams: 20 },
      { query: "lettuce, raw", grams: 10 },
    ],
  },
  { label: "meatballs", query: "meatballs, beef", grams: 120 },
  { label: "pork chop", query: "pork chop, cooked", grams: 150 },
  { label: "pulled pork", query: "pork, shredded, cooked", grams: 140 },
  { label: "ham slices", query: "ham, sliced", grams: 56 },
  { label: "sausages", query: "sausage, cooked", grams: 100 },
  { label: "hot dog", query: "frankfurter sandwich, plain", grams: 100 },
  { label: "lamb chops", query: "lamb chop, cooked", grams: 150 },
  { label: "grilled salmon fillet", query: "salmon, cooked", grams: 170 },
  { label: "tuna", query: "tuna, cooked", grams: 150 },
  { label: "white fish fillet", query: "fish fillet, cooked", grams: 150 },
  {
    label: "fish and chips",
    query: "fish, battered, fried",
    grams: 250,
    kind: "dish",
    components: [
      { query: "fish fillet, raw", grams: 110 },
      { query: "potato, raw", grams: 120 },
      { query: "wheat flour, white", grams: 20 },
      { query: "oil, vegetable", grams: 25 },
    ],
  },
  { label: "fish sticks", query: "fish sticks, breaded", grams: 100 },
  { label: "shrimp", query: "shrimp, cooked", grams: 85 },
  { label: "sushi rolls", query: "sushi", grams: 200 },
  { label: "canned sardines", query: "sardines, canned", grams: 90 },

  // --- Vegetarian protein ---------------------------------------------------
  { label: "tofu", query: "tofu, firm", grams: 122 },
  { label: "tempeh", query: "tempeh", grams: 100 },
  {
    label: "falafel",
    query: "falafel",
    grams: 120,
    aliases: ["round deep fried chickpea falafel balls"],
  },
  { label: "hummus", query: "hummus", grams: 60 },
  { label: "baked beans", query: "beans, baked", grams: 200 },
  { label: "black beans", query: "beans, black, cooked", grams: 172 },
  { label: "chickpeas", query: "chickpeas, cooked", grams: 164 },
  { label: "lentils", query: "lentils, cooked", grams: 198 },
  { label: "kidney beans", query: "beans, kidney, cooked", grams: 177 },
  { label: "edamame", query: "edamame, cooked", grams: 155 },

  // --- Vegetables -----------------------------------------------------------
  { label: "green salad", query: "lettuce salad with vegetables", grams: 150 },
  {
    label: "caesar salad",
    query: "caesar salad",
    grams: 200,
    kind: "dish",
    components: [
      { query: "lettuce, cos or romaine, raw", grams: 120 },
      { query: "salad dressing, caesar dressing", grams: 30 },
      { query: "cheese, parmesan", grams: 15 },
      { query: "croutons, plain", grams: 25 },
    ],
  },
  { label: "coleslaw", query: "coleslaw", grams: 120 },
  { label: "steamed broccoli", query: "broccoli, cooked", grams: 156 },
  { label: "cauliflower", query: "cauliflower, cooked", grams: 124 },
  { label: "green beans", query: "green beans, cooked", grams: 125 },
  {
    label: "carrots",
    query: "carrots, raw",
    grams: 122,
    aliases: [
      "a bunch of orange carrots with green stalks",
      "raw carrot roots",
      "sliced carrots",
    ],
  },
  { label: "peas", query: "peas, green, cooked", grams: 160 },
  { label: "corn on the cob", query: "corn, sweet, cooked", grams: 103 },
  { label: "spinach", query: "spinach, raw", grams: 30 },
  { label: "kale", query: "kale, raw", grams: 67 },
  { label: "cabbage", query: "cabbage, raw", grams: 89 },
  { label: "brussels sprouts", query: "brussels sprouts, cooked", grams: 156 },
  {
    label: "asparagus",
    query: "asparagus, cooked",
    grams: 134,
    aliases: [
      "long green asparagus spears with tips",
      "cooked green asparagus stalks",
    ],
  },
  { label: "zucchini", query: "zucchini, cooked", grams: 180 },
  { label: "eggplant", query: "eggplant, cooked", grams: 99 },
  { label: "bell peppers", query: "peppers, sweet, raw", grams: 119 },
  { label: "tomatoes", query: "tomatoes, red, raw", grams: 123 },
  { label: "cherry tomatoes", query: "tomatoes, cherry, raw", grams: 100 },
  { label: "cucumber", query: "cucumber, raw", grams: 104 },
  {
    label: "onion",
    query: "onions, raw",
    grams: 110,
    aliases: [
      "a raw onion bulb with papery brown skin",
      "sliced white onion rings",
    ],
  },
  { label: "mushrooms", query: "mushrooms, raw", grams: 70 },
  { label: "avocado", query: "avocado, raw", grams: 150 },
  { label: "beetroot", query: "beets, cooked", grams: 136 },
  { label: "pumpkin", query: "pumpkin, cooked", grams: 245 },
  { label: "roasted vegetables", query: "vegetables, mixed, cooked", grams: 180 },
  { label: "pickles", query: "pickles, cucumber, dill", grams: 60 },
  { label: "olives", query: "olives, ripe, canned", grams: 30 },
  { label: "seaweed salad", query: "seaweed, prepared", grams: 60 },

  // --- Potatoes -------------------------------------------------------------
  { label: "baked potato", query: "potato, baked", grams: 173 },
  {
    label: "mashed potatoes",
    query: "potatoes, mashed",
    grams: 210,
    aliases: [
      "a smooth scoop of white mashed potato",
      "creamy mashed potatoes with a spoon",
    ],
  },
  { label: "boiled potatoes", query: "potatoes, boiled", grams: 167 },
  { label: "roast potatoes", query: "potatoes, roasted", grams: 150 },
  { label: "french fries", query: "potatoes, french fried", grams: 117 },
  { label: "potato chips", query: "potato chips", grams: 28 },
  { label: "sweet potato", query: "sweet potato, cooked", grams: 200 },
  { label: "potato wedges", query: "potatoes, wedges, baked", grams: 150 },

  // --- Fruit ----------------------------------------------------------------
  { label: "apple", query: "apple, raw", grams: 182 },
  { label: "banana", query: "banana, raw", grams: 118 },
  {
    label: "orange",
    query: "orange, raw",
    grams: 131,
    aliases: [
      "a whole orange and an orange cut in half",
      "orange citrus fruit with orange peel",
    ],
  },
  { label: "mandarin oranges", query: "tangerine, raw", grams: 88 },
  { label: "grapes", query: "grapes, raw", grams: 92 },
  { label: "strawberries", query: "strawberries, raw", grams: 144 },
  { label: "blueberries", query: "blueberries, raw", grams: 148 },
  { label: "raspberries", query: "raspberries, raw", grams: 123 },
  { label: "blackberries", query: "blackberries, raw", grams: 144 },
  { label: "pineapple", query: "pineapple, raw", grams: 165 },
  { label: "mango", query: "mango, raw", grams: 165 },
  { label: "watermelon", query: "watermelon, raw", grams: 152 },
  { label: "melon", query: "cantaloupe, raw", grams: 156 },
  { label: "peach", query: "peach, raw", grams: 150 },
  { label: "pear", query: "pear, raw", grams: 178 },
  { label: "plum", query: "plum, raw", grams: 66 },
  { label: "cherries", query: "cherries, sweet, raw", grams: 138 },
  { label: "kiwi fruit", query: "kiwifruit, raw", grams: 69 },
  { label: "pomegranate", query: "pomegranate, raw", grams: 174 },
  { label: "grapefruit", query: "grapefruit, raw", grams: 123 },
  { label: "lemon", query: "lemon, raw", grams: 58 },
  { label: "dates", query: "dates, medjool", grams: 24 },
  { label: "raisins", query: "raisins", grams: 30 },
  { label: "dried apricots", query: "apricots, dried", grams: 35 },
  { label: "fruit salad", query: "fruit salad", grams: 200 },

  // --- Dairy ----------------------------------------------------------------
  { label: "glass of milk", query: "milk, whole", grams: 244 },
  { label: "cheddar cheese", query: "cheese, cheddar", grams: 28 },
  { label: "mozzarella cheese", query: "cheese, mozzarella", grams: 28 },
  { label: "feta cheese", query: "cheese, feta", grams: 28 },
  { label: "parmesan cheese", query: "cheese, parmesan", grams: 20 },
  { label: "cream cheese", query: "cheese, cream", grams: 30 },
  { label: "cottage cheese", query: "cheese, cottage", grams: 113 },
  { label: "greek yogurt", query: "yogurt, greek, plain", grams: 170 },
  { label: "butter", query: "butter, salted", grams: 14 },
  { label: "whipped cream", query: "cream, whipped", grams: 15 },
  { label: "ice cream", query: "ice cream, vanilla", grams: 66 },

  // --- Composed dishes ------------------------------------------------------
  {
    label: "pizza slice",
    query: "pizza, cheese",
    grams: 107,
    kind: "dish",
    components: [
      { query: "wheat flour, white", grams: 40 },
      { query: "cheese, mozzarella", grams: 30 },
      { query: "sauce, tomato, canned", grams: 30 },
      { query: "oil, olive", grams: 5 },
    ],
  },
  {
    label: "whole pizza",
    query: "pizza, cheese",
    grams: 300,
    kind: "dish",
    components: [
      { query: "wheat flour, white", grams: 110 },
      { query: "cheese, mozzarella", grams: 85 },
      { query: "sauce, tomato, canned", grams: 85 },
      { query: "oil, olive", grams: 14 },
    ],
  },
  {
    label: "sandwich",
    query: "sandwich, ham and cheese",
    grams: 200,
    kind: "dish",
    components: [
      { query: "bread, white", grams: 70 },
      { query: "ham, sliced", grams: 50 },
      { query: "cheese, cheddar", grams: 25 },
      { query: "lettuce, raw", grams: 10 },
      { query: "mayonnaise", grams: 12 },
    ],
  },
  { label: "club sandwich", query: "sandwich, club", grams: 250 },
  { label: "wrap", query: "wrap sandwich with chicken", grams: 250 },
  {
    label: "burrito",
    query: "burrito with beef and beans",
    grams: 250,
    kind: "dish",
    components: [
      { query: "tortilla, flour", grams: 70 },
      { query: "ground beef, raw", grams: 70 },
      { query: "beans, pinto, raw", grams: 25 },
      { query: "rice, white, raw", grams: 25 },
      { query: "cheese, cheddar", grams: 25 },
    ],
  },
  {
    label: "taco",
    query: "taco with beef",
    grams: 150,
    kind: "dish",
    components: [
      { query: "tortilla, corn", grams: 30 },
      { query: "ground beef, raw", grams: 60 },
      { query: "cheese, cheddar", grams: 20 },
      { query: "lettuce, raw", grams: 15 },
      { query: "tomatoes, red, raw", grams: 20 },
    ],
  },
  {
    label: "quesadilla",
    query: "quesadilla with cheese",
    grams: 200,
    kind: "dish",
    components: [
      { query: "tortilla, flour", grams: 90 },
      { query: "cheese, cheddar", grams: 70 },
      { query: "oil, vegetable", grams: 8 },
    ],
  },
  { label: "nachos", query: "nachos with cheese", grams: 200 },
  { label: "sushi platter", query: "sushi", grams: 250 },
  { label: "spring rolls", query: "spring roll", grams: 100 },
  { label: "dumplings", query: "dumpling, filled", grams: 150 },
  {
    label: "curry with rice",
    query: "chicken curry",
    grams: 350,
    kind: "dish",
    components: [
      { query: "chicken breast, raw", grams: 110 },
      { query: "rice, white, raw", grams: 65 },
      { query: "onions, raw", grams: 40 },
      { query: "tomatoes, red, raw", grams: 40 },
      { query: "oil, vegetable", grams: 12 },
      { query: "cream, heavy", grams: 20 },
    ],
  },
  {
    label: "stir fry with vegetables",
    query: "stir fry with vegetables",
    grams: 300,
    kind: "dish",
    components: [
      { query: "chicken breast, raw", grams: 100 },
      { query: "broccoli, raw", grams: 60 },
      { query: "peppers, sweet, raw", grams: 50 },
      { query: "carrots, raw", grams: 40 },
      { query: "oil, vegetable", grams: 12 },
      { query: "soy sauce", grams: 15 },
    ],
  },
  { label: "shepherds pie", query: "shepherd's pie", grams: 300 },
  {
    label: "chili con carne",
    query: "chili with beans",
    grams: 250,
    kind: "dish",
    components: [
      { query: "ground beef, raw", grams: 90 },
      { query: "beans, kidney, raw", grams: 40 },
      { query: "tomatoes, red, raw", grams: 70 },
      { query: "onions, raw", grams: 30 },
      { query: "oil, vegetable", grams: 8 },
    ],
  },
  { label: "bowl of soup", query: "soup, vegetable", grams: 245 },
  { label: "tomato soup", query: "soup, tomato", grams: 245 },
  { label: "chicken noodle soup", query: "soup, chicken noodle", grams: 245 },
  { label: "stew", query: "beef stew", grams: 250 },
  {
    // Decomposed rather than looked up: no FDC data type has a risotto row, so
    // the single-row path resolved to nothing and the item was dropped entirely.
    label: "risotto",
    query: "risotto",
    grams: 250,
    kind: "dish",
    components: [
      { query: "rice, white, raw", grams: 70 },
      { query: "butter, salted", grams: 15 },
      { query: "cheese, parmesan", grams: 20 },
      { query: "onions, raw", grams: 20 },
      { query: "oil, olive", grams: 5 },
    ],
  },
  { label: "paella", query: "paella", grams: 300 },
  { label: "meat pie", query: "meat pie", grams: 200 },
  {
    label: "quiche",
    query: "quiche with cheese",
    grams: 170,
    kind: "dish",
    components: [
      { query: "egg, whole, raw", grams: 70 },
      { query: "cream, heavy", grams: 40 },
      { query: "cheese, cheddar", grams: 30 },
      { query: "wheat flour, white", grams: 30 },
      { query: "butter, salted", grams: 15 },
    ],
  },
  {
    label: "poke bowl",
    query: "poke bowl with tuna and rice",
    grams: 350,
    kind: "dish",
    components: [
      { query: "rice, white, raw", grams: 80 },
      { query: "tuna, raw", grams: 120 },
      { query: "avocado, raw", grams: 50 },
      { query: "soy sauce", grams: 15 },
      { query: "cucumber, raw", grams: 40 },
    ],
  },
  { label: "grain bowl", query: "grain bowl with vegetables", grams: 350 },
  { label: "buddha bowl", query: "grain bowl with vegetables", grams: 350 },

  // --- Snacks, nuts and spreads --------------------------------------------
  { label: "almonds", query: "almonds, raw", grams: 28 },
  { label: "walnuts", query: "walnuts, raw", grams: 28 },
  { label: "cashews", query: "cashews, raw", grams: 28 },
  { label: "peanuts", query: "peanuts, roasted", grams: 28 },
  { label: "mixed nuts", query: "nuts, mixed", grams: 28 },
  { label: "peanut butter", query: "peanut butter", grams: 32 },
  { label: "sunflower seeds", query: "sunflower seeds", grams: 28 },
  { label: "pumpkin seeds", query: "pumpkin seeds", grams: 28 },
  { label: "chia seeds", query: "chia seeds", grams: 15 },
  { label: "popcorn", query: "popcorn, air popped", grams: 24 },
  {
    // Aliases here are corrective rather than descriptive. Bare "protein bar"
    // acted as a CLIP attractor in testing, winning photos of fried chicken and
    // appearing in the top four for rice. Averaging in specific phrasings pulls
    // it away from that generic basin.
    label: "protein bar",
    query: "protein bar",
    grams: 60,
    aliases: [
      "a rectangular wrapped protein energy bar",
      "a chocolate coated snack bar",
    ],
  },
  { label: "granola bar", query: "granola bar", grams: 40 },
  { label: "trail mix", query: "trail mix", grams: 40 },

  // --- Sweets ---------------------------------------------------------------
  { label: "chocolate bar", query: "chocolate, milk", grams: 45 },
  { label: "dark chocolate", query: "chocolate, dark", grams: 30 },
  { label: "cookies", query: "cookies, chocolate chip", grams: 32 },
  { label: "brownie", query: "brownie", grams: 56 },
  { label: "slice of cake", query: "cake, chocolate, with frosting", grams: 95 },
  { label: "cheesecake", query: "cheesecake", grams: 125 },
  { label: "cupcake", query: "cupcake with frosting", grams: 70 },
  { label: "muffin", query: "muffin, blueberry", grams: 113 },
  { label: "donut", query: "doughnut, glazed", grams: 60 },
  { label: "apple pie", query: "pie, apple", grams: 125 },
  { label: "pudding", query: "pudding, chocolate", grams: 140 },
  { label: "candy", query: "candy, hard", grams: 30 },
  { label: "gummy candy", query: "candy, gummy", grams: 40 },
  { label: "honey", query: "honey", grams: 21 },
  { label: "jam", query: "jam, preserves", grams: 20 },
  { label: "maple syrup", query: "syrup, maple", grams: 20 },

  // --- Drinks ---------------------------------------------------------------
  { label: "cup of black coffee", query: "coffee, brewed", grams: 237 },
  {
    label: "latte",
    query: "coffee latte with milk",
    grams: 350,
    kind: "dish",
    components: [
      { query: "coffee, brewed", grams: 120 },
      { query: "milk, whole", grams: 220 },
    ],
  },
  { label: "cup of tea", query: "tea, brewed", grams: 237 },
  { label: "orange juice", query: "orange juice", grams: 248 },
  { label: "apple juice", query: "apple juice", grams: 248 },
  {
    label: "smoothie",
    query: "fruit smoothie",
    grams: 300,
    kind: "dish",
    components: [
      { query: "banana, raw", grams: 100 },
      { query: "strawberries, raw", grams: 80 },
      { query: "yogurt, plain, whole milk", grams: 80 },
      { query: "milk, whole", grams: 60 },
    ],
  },
  { label: "glass of cola", query: "cola, carbonated", grams: 245 },
  { label: "glass of beer", query: "beer, regular", grams: 356 },
  { label: "glass of red wine", query: "wine, red", grams: 147 },
  { label: "glass of water", query: "water, tap", grams: 240 },
  { label: "protein shake", query: "protein shake with milk", grams: 300 },
  { label: "energy drink", query: "energy drink", grams: 250 },

  // --- Condiments and fats --------------------------------------------------
  { label: "olive oil", query: "oil, olive", grams: 14 },
  { label: "ketchup", query: "ketchup", grams: 17 },
  { label: "mayonnaise", query: "mayonnaise", grams: 14 },
  { label: "mustard", query: "mustard, yellow", grams: 5 },
  { label: "salad dressing", query: "salad dressing, ranch", grams: 30 },
  { label: "soy sauce", query: "soy sauce", grams: 16 },
  { label: "salsa", query: "salsa", grams: 36 },
  { label: "guacamole", query: "guacamole", grams: 60 },
  { label: "gravy", query: "gravy, brown", grams: 60 },
  { label: "tomato sauce", query: "tomato sauce", grams: 60 },
];
