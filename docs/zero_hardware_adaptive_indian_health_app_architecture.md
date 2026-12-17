# Zero-Hardware Adaptive Indian Health App: System Architecture & Logic

## 1. Core Philosophy
In most Indian households, users do not own kitchen scales, body weighing scales, or smartwatches, and they often do not cook their own meals. Instead of chasing fake gram-level precision, this system is built on three principles:

1. **Zero-Hardware Capture:** Runs on any budget Android/iOS smartphone using a standard 2D camera, microphone, built-in pedometer, and Android Sleep API.
2. **Directional Accuracy + Guardrails:** Tracks **calorie bands** (e.g., `1,800–2,000 kcal`), a **daily protein floor**, and **plate balance** rather than brittle exact numbers.
3. **3-Speed Continuous Adaptation:** A 6-month goal is never a rigid static plan. The app adapts **instantly** (meal-to-meal), **weekly** (habit/sleep), and **bi-weekly** (output-to-input recalibration).

---

## 2. Layer 1: Input Capture (Zero Hardware)

### A. Diet Input (Under 30 Seconds/Meal)
* **2D Photo Logging:** User snaps a normal flat photo of their plate. A multimodal Vision LLM identifies Indian dishes, detects the **source context** (steel *thali* = Home; plastic box/restaurant plate = Outside), and estimates relative portions (`Small / Medium / Large`).
* **Hinglish Voice Logging:** Captures what photos miss—hidden ghee, sugar in chai, biscuits, or office canteen meals (e.g., *"2 butter roti, thoda kadhai paneer, aur 1 cup chai"*).
* **Barcode / Label Scan:** Instant exact macros for packaged Indian snacks, protein bars, milk, and curd.
* **1-Tap Quick Chips (Optional Override):** `Light Oil` | `Normal` | `Oily` | `+ Ghee` | `+1 Extra Roti`.

### B. Activity & Workout Input
* **Passive Steps:** Pulled automatically via the phone's built-in accelerometer (Android **Health Connect** / iOS **HealthKit**).
* **10-Second Workout Log:** Voice or tap entry for gym or home workouts (e.g., *"3 sets 12 pushups, 20 min brisk walk"*).

### C. Sleep & Biofeedback Input
* **Automatic Sleep Tracking:** Uses Google's **Android Sleep API** (ambient light + phone motion sensors on Android 10+) to log sleep duration and bedtime automatically.
* **1-Tap Daily Check-In:** Morning (`Woke up fresh / tired`) and evening (`Hunger: Low / Normal / High`).

---

## 3. Layer 2: The Calculation Engine (In-Between Math)

### A. Initial Baseline Setup (Day 1)
Using age, sex, height, rough starting weight (estimated or last known), and activity level, the app calculates the user's starting **Total Daily Energy Expenditure ($TDEE$)** using the Mifflin-St Jeor equation:

$$BMR_{\text{male}} = (10 \times W) + (6.25 \times H) - (5 \times A) + 5$$
$$BMR_{\text{female}} = (10 \times W) + (6.25 \times H) - (5 \times A) - 161$$
$$TDEE = BMR \times \text{Activity Multiplier}$$

Where $W$ is weight in $\text{kg}$, $H$ is height in $\text{cm}$, and $A$ is age in years.

From $TDEE$, the app sets **four daily targets**:
1. **Daily Calorie Band:** For fat loss, a target deficit of $300\text{–}500\text{ kcal}$ expressed as a $\pm 100\text{ kcal}$ band (e.g., $1,750\text{–}1,950\text{ kcal}$).
2. **Daily Protein Floor ($P_{\text{target}}$):** Set to $1.2\text{–}1.6\text{ g}$ per $\text{kg}$ of target body weight (e.g., $85\text{–}100\text{ g/day}$).
3. **Daily Step Target ($S_{\text{target}}$):** Starts $1,500$ steps above the user's current baseline (e.g., $7,500\text{ steps/day}$).
4. **Outside-Meal Cap:** Maximum recommended outside/delivery meals per week (e.g., $\le 3\text{ meals/week}$).

### B. Meal Calorie & Macro Estimation Formula
Every logged meal is mapped against the **ICMR–NIN Indian Food Composition Tables (IFCT)** and standardized home recipes, then adjusted by a **Source Oil Multiplier ($M_{\text{oil}}$)**:

$$E_{\text{meal}} = \sum_{i=1}^{n} \left( E_{\text{base}, i} \times P_{\text{size}, i} \times M_{\text{oil}} \right) + E_{\text{extras}}$$

* $E_{\text{base}, i}$: Standard home-cooked calories for dish $i$.
* $P_{\text{size}, i}$: Portion multiplier (`Small` $= 0.7$, `Medium` $= 1.0$, `Large` $= 1.35$).
* $M_{\text{oil}}$: Cooking fat multiplier based on meal source:
  * **Home-cooked (Light/Normal):** $M_{\text{oil}} = 1.0$
  * **Home-cooked (Oily / Rich):** $M_{\text{oil}} = 1.25$
  * **Tiffin / Office Canteen:** $M_{\text{oil}} = 1.4$
  * **Restaurant / Food Delivery:** $M_{\text{oil}} = 1.8$
* $E_{\text{extras}}$: Explicitly logged additions (e.g., $+45\text{ kcal}$ per tsp ghee on roti, $+90\text{ kcal}$ per cup sweet chai).

### C. Real-Time Rolling Daily Budget
After every single meal or step sync, the app recalculates the user's remaining budget for the day:

$$E_{\text{remaining}} = E_{\text{target}} - E_{\text{consumed}} + E_{\text{bonus\_steps}}$$
$$P_{\text{remaining}} = P_{\text{target}} - P_{\text{consumed}}$$

*(Note: $E_{\text{bonus\_steps}}$ only credits $50\%$ of extra steps above $S_{\text{target}}$ so users don't overeat their workout burn.)*

---

## 4. Layer 3: Output Capture (No Weighing Scale)

Because most users don't own a bathroom scale, the app tracks real-world body composition changes using **three zero-hardware outputs**:

| Output Metric | How It's Captured | Frequency | What It Measures |
|---|---|---|---|
| **Waist / Fit Trend** | 2-second prompt: *"How do your reference jeans or belt notch feel?"* (`Tighter` / `Same` / `Looser`) or optional ₹20 tailor tape. | Every 2 weeks | **Visceral & Body Fat Trend** |
| **Visual Silhouette** | Optional guided front + side mirror photo (aligned with an on-screen outline, stored privately). | Monthly | **Visual Fat Loss & Recomposition** |
| **Strength Progression** | Tracking reps/weights on 3–4 benchmark moves (e.g., push-ups, squats, plank duration, or gym lifts). | Weekly | **Lean Muscle Mass Preservation / Gain** |
| **Weight Anchor (Optional)** | Logged *only* when the user happens to see a scale at a gym, clinic, or chemist. | Opportunistic | **Baseline Recalibration** |

---

## 5. Layer 4: The 3-Speed Dynamic Adaptation Engine

A 6-month plan fails when it stays static while real life happens. The app runs **three nested feedback loops** so recommendations update immediately when the user eats heavy, misses a workout, or stops seeing results.

### Speed 1: Instant / Same-Day Adaptation (Meal-to-Meal)
**Trigger:** Evaluated immediately after every food log.

* **Scenario A: Heavy / Oily Lunch (e.g., Biryani + Cold Drink = $950\text{ kcal}$)**
  * **Calculation:** $E_{\text{remaining}}$ drops sharply, while $P_{\text{remaining}}$ is still high.
  * **Instant Action:**
    1. **Dinner Swap:** App immediately updates the evening recommendation card from *"2 Roti + Sabzi + Dal"* to *"High-Protein Light Dinner: 100g Paneer Bhurji / 3 Egg Whites + Salad + 1 small bowl Curd (skip roti/rice tonight)."*
    2. **Activity Nudge:** Automatically bumps today's step target by $+2,000\text{ steps}$ (*"Take a 15-min walk after dinner to balance lunch"*).
* **Scenario B: User "Did Something Stupid" (Late-Night Binge / Party / $+1,000\text{ kcal}$ Over)**
  * **Calculation:** Daily surplus $S_{\text{excess}} = E_{\text{consumed}} - E_{\text{target}}$.
  * **Anti-Crash Rule:** Never tell the user to starve the next day (that triggers another binge).
  * **Instant Action:** Spreads the excess over the next **48–72 hours** as a gentle **Soft Rebalance**:
    * Cuts daily target by a capped maximum of $200\text{–}250\text{ kcal/day}$ for 3 days.
    * Adds $+1,500\text{ steps/day}$ for 3 days.
    * Sends a zero-guilt message: *"Heavy night logged—no stress. We've trimmed 1 roti/day and added a short walk for the next 3 days to keep your 6-month goal on track."*
* **Scenario C: Low Protein by 5:00 PM ($P_{\text{consumed}} < 40\%$ of $P_{\text{target}}$)**
  * **Instant Action:** Pushes a targeted evening snack/dinner swap (*"You're 45g short on protein today. Add 2 boiled eggs, 100g soya chunks, or 1 scoop whey before bed"*).

---

### Speed 2: Weekly Adaptation (Habits, Sleep & Recovery)
**Trigger:** Runs every Sunday night using the last 7 days of inputs.

* **Sleep Debt Rule:** If average sleep $< 6\text{ hours}$ for $3+$ days AND late-night carb snacking increases $\rightarrow$ App shifts focus from cutting calories to **bedtime reminders + high-fiber/high-protein dinners** to control hunger hormones.
* **Outside-Food Drift:** If outside meals $> 4\text{ in a week}$ $\rightarrow$ App activates a **"Home-Food Reset"** for the next 3 days and flags the exact calorie impact of outside oil.
* **Activity Drop:** If weekly average steps drop by $> 25\%$ $\rightarrow$ Temporarily tightens daily carb portions by $\sim 150\text{ kcal}$ until movement picks back up.

---

### Speed 3: Bi-Weekly / Monthly Journey Recalibration (6-Month Plan Shift)
**Trigger:** Runs every 14 days by comparing **Logged Inputs** against **Real-World Outputs** (Jeans/Waist fit + Strength).

This solves the **"hidden calorie" problem** (e.g., mom's food having more oil than estimated) without ever needing a kitchen scale.

| Logged Inputs (Last 14 Days) | Real-World Outputs (Jeans / Strength) | System Diagnosis | Automatic Journey Adjustment |
|---|---|---|---|
| **On Track** ($\ge 80\%$ adherence) | **Jeans Looser + Strength Up/Same** | Optimal fat loss & muscle retention | **No change.** Keep current targets. |
| **On Track** ($\ge 80\%$ adherence) | **Jeans Same/Tighter** | Hidden calorie offset (underestimated portions or home oil) | **Silent Recalibration:** Lower app calorie target by $150\text{–}200\text{ kcal}$ (or cut 1 daily carb serving) + add $+1,500\text{ steps/day}$. |
| **On Track** ($\ge 80\%$ adherence) | **Jeans Looser + Strength Dropping** | Deficit too steep or protein too low (muscle loss risk) | **Protect Muscle:** Increase daily protein floor by $+15\text{ g}$ and add $+150\text{ kcal}$ on workout days. |
| **Off Track** ($< 50\%$ adherence / Vacation / Binge) | **Jeans Tighter** | User fell off the plan | **Dynamic Timeline Shift:** Recalculate the 6-month target date (e.g., extend by 2 weeks OR offer a 2-week "Back-on-Track" focus phase with higher steps) instead of letting the user quit. |

---

## 6. End-to-End Example: How It Works in Real Life

1. **9:00 AM (Input):** User snaps a photo of 2 *aloo parathas* with butter and speaks *"1 cup sweet chai"*.
   * *Engine:* Logs $\sim 680\text{ kcal}$, $14\text{ g}$ protein. Flags high morning carbs/fats.
2. **1:30 PM (Instant Adaptation):** Before lunch, the app's home card suggests: *"Morning was carb-heavy. For lunch, keep rice/roti to 1 serving and double up on dal, curd, or chicken/paneer."*
3. **2:00 PM (User Goes Off-Script):** User eats an oily office canteen *chole bhature* ($\sim 850\text{ kcal}$) and logs it by voice.
   * *Engine:* Daily total is now $1,530\text{ kcal}$ out of an $1,850\text{ kcal}$ target, with only $28\text{ g}$ protein.
4. **2:01 PM (Instant Rebalance):**
   * Dinner recommendation immediately switches to: **300 kcal High-Protein Light Dinner** (e.g., *100g grilled paneer / 4 egg whites + cucumber salad*).
   * Step goal bumps from $7,500 \rightarrow 9,500$.
   * Excess calories ($200\text{ kcal}$) are softly trimmed from tomorrow's lunch/dinner budget.
5. **Day 28 (Bi-Weekly Output Check):** User logs that their reference jeans feel **the same** despite logging "mostly green" days.
   * *Engine:* Realizes the user's home cooking oil or portion sizes are $\sim 200\text{ kcal/day}$ higher than estimated. Automatically tightens the daily calorie band by $200\text{ kcal}$ and suggests swapping 1 dinner roti for curd/dal going forward—keeping the 6-month transformation on track without ever touching a scale.