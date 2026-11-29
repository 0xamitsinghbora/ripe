const http = require('http');
const url = require('url');

const PORT = 8000;

// In-memory state store
const db = {
  users: {},
  profiles: {},
  mealPlans: {},
  foodLogs: {},
  recipes: {},
  shoppingLists: {},
  foodRequests: []
};

// Standard Indian Food Database with realistic macros and portion conversions
const FOOD_DATABASE = [
  { food_id: 'f_roti', name: 'Roti / Chapati (Whole Wheat)', calories: 104, protein: 3.1, carbs: 20.0, fat: 0.9, fibre: 2.7, piece_to_grams: 40, serve_to_grams: 80 },
  { food_id: 'f_paneer', name: 'Paneer (Raw / Cottage Cheese)', calories: 265, protein: 18.3, carbs: 3.4, fat: 20.8, fibre: 0, serve_to_grams: 100 },
  { food_id: 'f_egg', name: 'Boiled Egg (Whole)', calories: 155, protein: 12.6, carbs: 1.1, fat: 10.6, fibre: 0, piece_to_grams: 50 },
  { food_id: 'f_eggwhite', name: 'Egg White (Boiled)', calories: 52, protein: 10.9, carbs: 0.7, fat: 0.2, fibre: 0, piece_to_grams: 33 },
  { food_id: 'f_dal', name: 'Yellow Dal Tadka (Cooked)', calories: 116, protein: 7.0, carbs: 18.0, fat: 1.5, fibre: 4.0, serve_to_grams: 150 },
  { food_id: 'f_chicken', name: 'Chicken Breast (Cooked / Grilled)', calories: 165, protein: 31.0, carbs: 0.0, fat: 3.6, fibre: 0, serve_to_grams: 100 },
  { food_id: 'f_rice', name: 'Steamed Basmati Rice', calories: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fibre: 0.4, serve_to_grams: 150 },
  { food_id: 'f_curd', name: 'Curd / Dahi (Plain Low Fat)', calories: 60, protein: 3.5, carbs: 4.7, fat: 3.0, fibre: 0, serve_to_grams: 100 },
  { food_id: 'f_oats', name: 'Oats with Milk & Almonds', calories: 170, protein: 7.0, carbs: 26.0, fat: 4.2, fibre: 3.5, serve_to_grams: 200 },
  { food_id: 'f_chilla', name: 'Moong Dal Chilla / Puda', calories: 130, protein: 7.5, carbs: 19.0, fat: 2.8, fibre: 3.8, piece_to_grams: 60 },
  { food_id: 'f_sprouts', name: 'Sprouted Moong Salad', calories: 105, protein: 7.2, carbs: 18.5, fat: 0.5, fibre: 4.5, serve_to_grams: 120 },
  { food_id: 'f_poha', name: 'Kanda Poha with Peanuts', calories: 160, protein: 3.8, carbs: 28.5, fat: 3.5, fibre: 2.0, serve_to_grams: 150 },
  { food_id: 'f_whey', name: 'Whey Protein (1 Scoop in Water)', calories: 120, protein: 24.0, carbs: 2.0, fat: 1.5, fibre: 0, serve_to_grams: 30 },
  { food_id: 'f_peanutbutter', name: 'Peanut Butter (Natural, 1 tbsp)', calories: 95, protein: 4.0, carbs: 3.2, fat: 8.0, fibre: 1.0, serve_to_grams: 16 },
  { food_id: 'f_fish', name: 'Rohu / Fish Curry (Light)', calories: 145, protein: 20.5, carbs: 2.5, fat: 6.0, fibre: 0.5, serve_to_grams: 150 },
  { food_id: 'f_rajma', name: 'Rajma Masala (Cooked)', calories: 135, protein: 8.0, carbs: 21.0, fat: 2.0, fibre: 5.5, serve_to_grams: 150 },
  { food_id: 'f_chole', name: 'Chole / Chickpea Curry', calories: 150, protein: 7.5, carbs: 22.0, fat: 3.5, fibre: 5.0, serve_to_grams: 150 },
  { food_id: 'f_almonds', name: 'Raw Almonds / Badam (10 pcs)', calories: 70, protein: 2.5, carbs: 2.5, fat: 6.0, fibre: 1.5, piece_to_grams: 12 }
];

// Helper: Calculate BMR and TDEE
function calculateNutrition(profile) {
  const weight = Number(profile.weight) || 70;
  const height = Number(profile.height) || 170;
  const age = Number(profile.age) || 25;
  const gender = profile.gender || 'male';
  const goal = profile.goal || 'muscle_gain';
  const activity = profile.activity_level || profile.activityLevel || 'moderate';

  // Mifflin-St Jeor formula
  const bmr = 10 * weight + 6.25 * height - 5 * age + (gender === 'female' ? -161 : 5);
  const multipliers = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725 };
  const tdee = Math.round(bmr * (multipliers[activity] || 1.55));

  let calories = tdee;
  let weeks = null;

  if (goal === 'fat_loss') {
    calories = Math.max(1200, tdee - 450);
    const goalWeight = Number(profile.goal_weight) || (weight - 5);
    weeks = Math.round(Math.abs(weight - goalWeight) / 0.5);
  } else if (goal === 'muscle_gain') {
    calories = tdee + 300;
  }

  const protein = Math.round(weight * 1.8);
  const fat = Math.round((calories * 0.25) / 9);
  const carbs = Math.max(50, Math.round((calories - (protein * 4 + fat * 9)) / 4));

  return {
    tdee,
    calorie_target: calories,
    protein_g: protein,
    carbs_g: carbs,
    fat_g: fat,
    weeks_to_goal: weeks
  };
}

// Helper: Generate complete 7-day Indian meal plan
function generateWeeklyMealPlan(profile) {
  const targets = calculateNutrition(profile);
  const isNonVeg = profile.dietary_pref === 'nonveg';
  const nonVegDays = Array.isArray(profile.nonveg_days) ? profile.nonveg_days : [];

  const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const plan = {
    plan_exists: true,
    targets: {
      calories: targets.calorie_target,
      protein: targets.protein_g,
      carbs: targets.carbs_g,
      fat: targets.fat_g
    },
    days: {}
  };

  daysOfWeek.forEach((day) => {
    const allowsNonVegToday = isNonVeg && (nonVegDays.length === 0 || nonVegDays.includes(day));

    plan.days[day] = {
      breakfast: [
        allowsNonVegToday
          ? {
              food_id: 'f_egg',
              meal_plan_item_id: `${day}_bf_1`,
              meal_type: 'breakfast',
              meal_slot: 'breakfast',
              name: 'Boiled Eggs with Multi-grain Toast',
              calories: 320,
              protein: 20,
              carbs: 28,
              fat: 14,
              quantity_grams: 160,
              quantity_display: '2 whole eggs + 2 slices toast',
              quantity_unit: 'serve',
              explanation: 'High bio-availability protein and complex carbs to jumpstart your day.'
            }
          : {
              food_id: 'f_chilla',
              meal_plan_item_id: `${day}_bf_1`,
              meal_type: 'breakfast',
              meal_slot: 'breakfast',
              name: 'Moong Dal Chilla with Mint Chutney',
              calories: 290,
              protein: 16,
              carbs: 38,
              fat: 8,
              quantity_grams: 150,
              quantity_display: '2 chillas (approx 150g)',
              quantity_unit: 'piece',
              explanation: 'Light, nutrient-dense breakfast with low glycemic index.'
            }
      ],
      lunch: [
        allowsNonVegToday
          ? {
              food_id: 'f_chicken',
              meal_plan_item_id: `${day}_lu_1`,
              meal_type: 'lunch',
              meal_slot: 'lunch',
              name: 'Chicken Breast Tikka with 2 Phulkas & Salad',
              calories: 510,
              protein: 42,
              carbs: 45,
              fat: 12,
              quantity_grams: 280,
              quantity_display: '150g chicken + 2 phulkas',
              quantity_unit: 'serve',
              explanation: 'Lean protein meal optimizing muscle recovery during the workday.'
            }
          : {
              food_id: 'f_paneer',
              meal_plan_item_id: `${day}_lu_1`,
              meal_type: 'lunch',
              meal_slot: 'lunch',
              name: 'Paneer Bhurji with 2 Rotis & Dahi',
              calories: 520,
              protein: 28,
              carbs: 46,
              fat: 22,
              quantity_grams: 300,
              quantity_display: '100g paneer + 2 rotis + 1 bowl curd',
              quantity_unit: 'serve',
              explanation: 'Balanced combination of slow-digesting casein and whole grains.'
            }
      ],
      snack: [
        {
          food_id: 'f_sprouts',
          meal_plan_item_id: `${day}_sn_1`,
          meal_type: 'snack',
          meal_slot: 'snack',
          name: 'Sprouted Moong Chaat with 10 Almonds',
          calories: 180,
          protein: 10,
          carbs: 22,
          fat: 6,
          quantity_grams: 130,
          quantity_display: '1 bowl sprouts + almonds',
          quantity_unit: 'serve',
          explanation: 'Low-calorie high-fibre snack to eliminate evening energy slumps.'
        }
      ],
      dinner: [
        {
          food_id: 'f_dal',
          meal_plan_item_id: `${day}_di_1`,
          meal_type: 'dinner',
          meal_slot: 'dinner',
          name: 'Yellow Dal Tadka with 1 Roti & Steamed Rice',
          calories: 420,
          protein: 18,
          carbs: 68,
          fat: 8,
          quantity_grams: 280,
          quantity_display: '1 bowl dal + 1 roti + half bowl rice',
          quantity_unit: 'serve',
          explanation: 'Easily digestible comforting dinner supporting restorative sleep.'
        }
      ]
    };
  });

  return plan;
}

const server = http.createServer(async (req, res) => {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const query = parsedUrl.query;

  // Helper to read JSON body
  const readBody = () =>
    new Promise((resolve) => {
      let data = '';
      req.on('data', (chunk) => (data += chunk));
      req.on('end', () => {
        try {
          resolve(data ? JSON.parse(data) : {});
        } catch {
          resolve({});
        }
      });
    });

  // Helper to respond JSON
  const sendJson = (status, payload) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(payload));
  };

  console.log(`[IndiFit Backend] ${req.method} ${pathname}`);

  try {
    // 1. Health check
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(200, { status: 'ok', service: 'IndiFit Local Mock Server' });
    }

    // 2. Nutrition Preview
    if (pathname === '/api/nutrition-preview' && req.method === 'POST') {
      const body = await readBody();
      const result = calculateNutrition(body);
      return sendJson(200, result);
    }

    // 3. Onboarding
    if (pathname === '/api/onboarding' && req.method === 'POST') {
      const body = await readBody();
      const userId = body.user_id || 'default_user';
      db.profiles[userId] = { ...body, id: userId };
      db.mealPlans[userId] = generateWeeklyMealPlan(body);

      return sendJson(200, {
        success: true,
        user_id: userId,
        plan_status: 'ready',
        profile: db.profiles[userId]
      });
    }

    // 4. Meal Plan Fetch
    if (pathname === '/api/meal-plan' && req.method === 'GET') {
      const userId = query.user_id || Object.keys(db.mealPlans)[0];
      let plan = db.mealPlans[userId];

      if (!plan) {
        // If profile exists or fallback
        const profile = db.profiles[userId] || { weight: 70, height: 170, goal: 'muscle_gain' };
        plan = generateWeeklyMealPlan(profile);
        db.mealPlans[userId] = plan;
      }

      return sendJson(200, plan);
    }

    // 5. Generate Meal Plan
    if (pathname === '/api/meal-plan/generate' && req.method === 'POST') {
      const body = await readBody();
      const userId = body.user_id || 'default_user';
      const profile = db.profiles[userId] || { weight: 70, height: 170, goal: 'muscle_gain' };
      db.mealPlans[userId] = generateWeeklyMealPlan(profile);

      return sendJson(200, { success: true, status: 'ready' });
    }

    // 6. Profile Fetch
    if (pathname.startsWith('/api/profile/') && req.method === 'GET') {
      const userId = pathname.split('/').pop();
      const profile = db.profiles[userId] || {
        user_id: userId,
        goal: 'muscle_gain',
        dietary_pref: 'veg',
        weight: 70,
        height: 170,
        activity_level: 'moderate',
        cooking_time_mins: 30,
        weekly_budget_inr: 2000
      };
      return sendJson(200, profile);
    }

    // 7. Food Search
    if (pathname === '/api/foods/search' && req.method === 'GET') {
      const q = (query.q || '').toLowerCase().trim();
      const matches = FOOD_DATABASE.filter(
        (f) => !q || f.name.toLowerCase().includes(q)
      );
      return sendJson(200, matches);
    }

    // 8. Swap Meal
    if (pathname === '/api/meal-plan/swap' && req.method === 'POST') {
      const body = await readBody();
      const options = [
        {
          food_id: 'f_paneer',
          name: 'Paneer Bhurji with 1 Phulka',
          calories: 380,
          protein: 22,
          carbs: 26,
          fat: 18,
          quantity_grams: 180,
          quantity_display: '1 bowl + 1 phulka',
          quantity_unit: 'serve',
          explanation: 'Similar protein and lower glycemic load.'
        },
        {
          food_id: 'f_egg',
          name: '3 Egg White Omelette with Whole Wheat Toast',
          calories: 310,
          protein: 24,
          carbs: 28,
          fat: 7,
          quantity_grams: 200,
          quantity_display: '3 egg whites + 2 toasts',
          quantity_unit: 'serve',
          explanation: 'Leaner option with ultra-fast protein absorption.'
        },
        {
          food_id: 'f_chole',
          name: 'Chole Masala with Brown Rice',
          calories: 420,
          protein: 16,
          carbs: 64,
          fat: 9,
          quantity_grams: 250,
          quantity_display: '1 bowl chole + 1 bowl rice',
          quantity_unit: 'serve',
          explanation: 'Plant-powered fiber-rich alternative.'
        }
      ];
      return sendJson(200, { options });
    }

    // 9. Swap Confirm
    if (pathname === '/api/meal-plan/swap/confirm' && req.method === 'POST') {
      const body = await readBody();
      return sendJson(200, { success: true, message: 'Meal replaced successfully' });
    }

    // 10. Log Meal
    if (pathname === '/api/log-meal' && req.method === 'POST') {
      const body = await readBody();
      const userId = body.user_id || 'default_user';
      const date = body.date || new Date().toISOString().split('T')[0];

      if (!db.foodLogs[userId]) db.foodLogs[userId] = {};
      if (!db.foodLogs[userId][date]) db.foodLogs[userId][date] = [];

      const logEntry = {
        id: `log_${Date.now()}`,
        ...body,
        created_at: new Date().toISOString()
      };
      db.foodLogs[userId][date].push(logEntry);

      return sendJson(200, { success: true, log: logEntry });
    }

    // 11. Get Food Logs
    if (pathname === '/api/food-logs' && req.method === 'GET') {
      const userId = query.user_id || 'default_user';
      const date = query.date || new Date().toISOString().split('T')[0];
      const logs = (db.foodLogs[userId] && db.foodLogs[userId][date]) || [];

      const totals = logs.reduce(
        (acc, item) => ({
          calories: acc.calories + (Number(item.calories) || 0),
          protein: acc.protein + (Number(item.protein) || 0),
          carbs: acc.carbs + (Number(item.carbs) || 0),
          fat: acc.fat + (Number(item.fat) || 0)
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
      );

      const followedCount = logs.filter((l) => l.status === 'followed').length;
      const adherence = logs.length > 0 ? Math.round((followedCount / logs.length) * 100) : 0;

      return sendJson(200, { logs, totals, adherence });
    }

    // 12. Delete Food Log
    if (pathname.startsWith('/api/food-logs/') && req.method === 'DELETE') {
      const logId = pathname.split('/').pop();
      const userId = query.user_id || 'default_user';
      if (db.foodLogs[userId]) {
        Object.keys(db.foodLogs[userId]).forEach((d) => {
          db.foodLogs[userId][d] = db.foodLogs[userId][d].filter((l) => l.id !== logId);
        });
      }
      return sendJson(200, { success: true });
    }

    // 13. Shopping List
    if (pathname === '/api/shopping-list' && req.method === 'GET') {
      const items = [
        { food_id: 'f_paneer', name: 'Paneer (Raw)', quantity: '500', unit: 'g', owned: false },
        { food_id: 'f_egg', name: 'Eggs (Dozen)', quantity: '12', unit: 'piece', owned: true },
        { food_id: 'f_oats', name: 'Rolled Oats', quantity: '1', unit: 'kg', owned: true },
        { food_id: 'f_dal', name: 'Toor / Moong Dal', quantity: '1', unit: 'kg', owned: false },
        { food_id: 'f_rice', name: 'Basmati Rice', quantity: '2', unit: 'kg', owned: true },
        { food_id: 'f_curd', name: 'Curd / Dahi', quantity: '1', unit: 'kg', owned: false },
        { food_id: 'f_almonds', name: 'Almonds', quantity: '250', unit: 'g', owned: false }
      ];
      return sendJson(200, { items });
    }

    // 14. Shopping List Mark Owned
    if (pathname === '/api/shopping-list/mark-owned' && req.method === 'POST') {
      const body = await readBody();
      return sendJson(200, { success: true });
    }

    // 15. Recipes
    if (pathname === '/api/recipes' && req.method === 'GET') {
      const userId = query.user_id || 'default_user';
      const recipes = db.recipes[userId] || [
        {
          id: 'rec_1',
          name: 'High-Protein Moong Scramble',
          calories: 340,
          protein: 26,
          carbs: 22,
          fat: 12,
          ingredients: [
            { name: 'Moong Dal Sprouts', quantity_display: '100g', quantity_unit: 'g', calories: 105, protein: 7.2 },
            { name: 'Paneer', quantity_display: '80g', quantity_unit: 'g', calories: 212, protein: 14.6 }
          ]
        }
      ];
      return sendJson(200, recipes);
    }

    if (pathname === '/api/recipes' && req.method === 'POST') {
      const body = await readBody();
      const userId = body.user_id || 'default_user';
      if (!db.recipes[userId]) db.recipes[userId] = [];
      const newRec = {
        id: `rec_${Date.now()}`,
        ...body
      };
      db.recipes[userId].push(newRec);
      return sendJson(200, newRec);
    }

    if (pathname.startsWith('/api/recipes/') && req.method === 'DELETE') {
      const recId = pathname.split('/').pop();
      const userId = query.user_id || 'default_user';
      if (db.recipes[userId]) {
        db.recipes[userId] = db.recipes[userId].filter((r) => r.id !== recId);
      }
      return sendJson(200, { success: true });
    }

    // 16. Food Request
    if (pathname === '/api/food-requests' && req.method === 'POST') {
      const body = await readBody();
      db.foodRequests.push({ id: `req_${Date.now()}`, ...body });
      return sendJson(200, { success: true, request_id: `req_${Date.now()}` });
    }

    // Default 404
    return sendJson(404, { detail: 'Endpoint not found' });
  } catch (error) {
    console.error('Server error:', error);
    return sendJson(500, { detail: 'Internal Server Error', error: error.message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n=================================================`);
  console.log(`  IndiFit Local Mock Server Running on port ${PORT}`);
  console.log(`  Local URL:   http://localhost:${PORT}`);
  console.log(`  Network URL: http://192.168.1.27:${PORT}`);
  console.log(`=================================================\n`);
});
