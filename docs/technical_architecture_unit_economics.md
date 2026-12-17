# Technical Architecture, API Stack & Unit Economics

## 1. End-to-End System Architecture

Designed to be built lean by a small team (or solo developer for MVP) while scaling cleanly to millions of users across budget Android phones and flagship iOS devices.

### A. Mobile Client (Cross-Platform)
* **Framework:** **Flutter** or **React Native (Expo)** — single codebase for Android (critical for India/Brazil) and iOS (critical for US/UK/UAE).
* **On-Device Sensors & SDKs:**
  * **Android:** `Health Connect` (steps, workouts, optional wearables) + **Google Play Services Sleep API** (automatic zero-wearable sleep detection on Android 10+).
  * **iOS:** `Apple HealthKit` (steps, Apple Watch heart rate/workouts/sleep, Bluetooth smart-scale sync).
* **Image & Audio Preprocessing:** Resize food photos on-device to `512x512` JPEG (~40–60 KB) before upload to slash bandwidth on Indian 4G networks and cut Vision LLM token costs by $> 60\%$.

### B. Backend & Data Layer
* **API Server:** **FastAPI (Python)** or **Node.js (TypeScript)** deployed on Cloud Run / AWS ECS (auto-scaling, pay-per-request).
* **Primary Database:** **PostgreSQL** (Supabase or AWS RDS) storing user profiles, daily logs, 3-speed adaptation states, and bi-weekly output history.
* **Vector & Food Search:** `pgvector` inside PostgreSQL storing standardized food databases:
  * **India:** ICMR–NIN Indian Food Composition Tables (IFCT) + curated home/restaurant recipes.
  * **Global:** USDA FoodData Central + OpenFoodFacts (barcode lookup).
  * **Regional:** Curated GCC/Arabic and Singapore/Asian hawker datasets.
* **Caching Layer:** **Redis** for instant barcode lookups, recurring habit widgets (*Morning Chai*, *2 Boiled Eggs*), and cached common meal parses.

### C. AI Pipeline (Fast, Cheap, Multilingual)
1. **Food Photo Parsing:** Multimodal fast vision model (e.g., **Gemini 2.5 Flash** or **GPT-4o-mini**) with strict JSON structured output returning: `dish_name`, `estimated_portion_size`, `detected_source` (`home/canteen/restaurant`), and `confidence_score`.
2. **Multilingual Voice-to-Nutrition:**
   * Audio transcribed & parsed in a single pass using native multimodal audio models (e.g., **Gemini Flash Audio**) or **Whisper / Deepgram** $\rightarrow$ lightweight LLM JSON extractor.
   * Handles code-switched speech natively (*Hinglish, Arabizi, Singlish*).
3. **Deterministic Nutrition Math:** **Never let the LLM hallucinate final calories.** The LLM only identifies dishes, portions, and source context; the backend looks up exact calories/macros from PostgreSQL (IFCT/USDA) and runs the deterministic $E_{\text{meal}}$ and 3-Speed Adaptation formulas.

---

## 2. Core Database Schema (Simplified)

* `users`: `id`, `country`, `bmr`, `tdee`, `calorie_band_low`, `calorie_band_high`, `protein_floor`, `step_target`, `hidden_calorie_offset` (updated every 14 days).
* `meal_logs`: `id`, `user_id`, `timestamp`, `input_type` (`photo/voice/barcode/widget`), `source_type` (`home/canteen/restaurant`), `items_json`, `total_kcal`, `total_protein`, `oil_multiplier`.
* `daily_state`: `user_id`, `date`, `kcal_consumed`, `protein_consumed`, `steps`, `sleep_hours`, `active_rebalance_kcal` (for 72-hour soft rebalance), `next_meal_recommendation_json`.
* `output_checkins`: `id`, `user_id`, `date`, `jeans_fit` (`tighter/same/looser`), `waist_cm` (optional), `weight_kg` (optional), `strength_trend` (`up/same/down`).

---

## 3. Cost Optimization Strategies (Keeping AI Cheap)

Running Vision/Voice AI on ₹199/month Indian users will destroy margins unless you engineer for low token usage:
1. **Image Downscaling:** `512x512` resolution is plenty for food recognition and uses the minimum vision token tier.
2. **Tiered Model Routing:** Use ultra-low-cost Flash/Mini models for 95% of logs; only escalate to a heavier model if `confidence_score < 0.7`.
3. **Zero-Cost Logs:** Barcode scans, 1-tap Habit Widgets (*Morning Chai*, *+1 Roti*), and "Log Again" favorites hit PostgreSQL/Redis directly with **\$0.00 AI cost**.
4. **Prompt Caching:** Cache the static system prompt + JSON schema to cut input token costs by 50–75%.

---

## 4. Unit Economics: AI Cost vs. Subscription Revenue

Assuming an active paid user logs **3.5 meals/day** ($\sim 105\text{ meals/month}$):
* **40% Zero-Cost Logs** (widgets, barcodes, repeat meals) $= 42\text{ logs} \times \$0.00 = \$0.00$
* **60% AI Photo / Voice Logs** $= 63\text{ logs/month}$ at $\sim \$0.0015\text{–}\$0.0025\text{ per call}$ (using downscaled images + Flash/Mini models) $= \mathbf{\$0.10\text{–}\$0.16/\text{month}}$
* **Instant Recommendation & Weekly Coaching Calls** ($\sim 35\text{ text calls/month}$) $= \mathbf{\$0.04\text{–}\$0.06/\text{month}}$
* **Infrastructure (DB, Storage, Hosting per active user)** $= \mathbf{\$0.05\text{–}\$0.08/\text{month}}$

$$\text{Total Monthly COGS per Active Paid User} \approx \$0.19\text{–}\$0.30\text{ (₹16–₹25)}$$

### Gross Margin Comparison Across Markets

| Market Tier | Monthly Price | App Store Fee *(15% Small Biz)* | Monthly COGS *(AI + Infra)* | Net Gross Profit / User / Mo | Gross Margin |
|---|---|---|---|---|---|
| **India (₹249 / mo)** | \$2.95 | \$0.44 | \$0.25 | **\$2.26 (₹190)** | **~76%** |
| **UAE / Singapore** | \$11.99 | \$1.80 | \$0.28 | **\$9.91** | **~83%** |
| **USA / UK / EU** | \$16.99 | \$2.55 | \$0.30 | **\$14.14** | **~83%** |

*(Note: Even on ₹199/month in India, keeping AI COGS around ₹20/month via downscaled images and zero-cost repeat widgets yields a healthy **70%+ gross margin**, while Western and Gulf markets generate **80%+ margins** that easily fund paid user acquisition.)*