# ONBOARDING

- [ ] Basics
      a. what's you sex? male/female
      b. when were you born? dd/mm/yyyy
      c. what is your activity level?
  - sedentary: little or no physical activity, desk job or minimal movement throughout the day. eg: office work, watching tv and minimal walking.
  - lightly active: a job that involves some physical activity or light intensity exercise 1-3 days per week. eg: light walking, casual biking, or household chores
  - moderately active: jobs that keep you on your feet most of the day, or moderate intensity exercise 3-5 days per week. eg: gym session, running, or active jobs like retail
  - very active: a very physical job, very hard exercise, or physical training. eg: pro-athelete, military training, or jobs with continous high physical activity.
    d. any dietary preferences? vegan/vegetarian

- [ ] Do you have a measuing tape?
      a. if yes, move to Measurements
      b. if "skip, remind me later", sends a push notification in 4 hours and move to Goal

- [ ] Measurements
      a. How tall are you? ft'inch/cm
      b. How much do you weight? kg/lb
      c. How much is your neck? cm
      male: just below adam's apple
      female: narrowest point of the neck
      d. How much is your waist? cm
      male: horizontally directly over the navel (belly button)
      female: horizontally at the narrowest point of the abdomen
      e. How much is your hip? cm
      male/female: horizontally at the widest part of the hips and buttocks.

- [ ] Goal
      a. What's your goal?
  - fat loss
  - maintaince
  - muscle gain
    b. fat loss
  - 0.25 kg/week (slow)
  - 0.5 kg/week (moderate)
  - 1 kg/week (aggressive)
    c. muscle gain
  - 0.25 kg/week (slow)
  - 0.5 kg/week (moderate)
  - 1 kg/week (aggressive)

# Loading

- [x] Calculation Animation

# Result

a. remove carbs, fats
b. remove more info button
c. body shape, estimated body fat

Men: BFP = 495/(1.0324 - 0.19077 _ log10(waist-neck) + 0.15456 _ log10(height)) - 450
Women: $BFP = 495/(1.29579 - 0.35004 _ log10(waist+hip-neck) + 0.22100 _ log10(height)) - 450
LBM = Weight _ (1 - BFP)
BMR = 370 + (21.6 _ LBM(kg))
d. TDEE - total daily energy expenditure
Men: BMR = (10 _ Weight) + (6.25 _ Height) - (5 _ Age) + 5
Women: BMR = (10 _ Weight) + (6.25 _ Height) - (5 _ Age) - 161
TDEE = BMR \* (Sedentary = 1.2, Lightly Active = 1.375, Moderately Active = 1.55, Very Active = 1.725)
d. protien only, no carbs, sugar

diet tracker
raw ingrideient photo with food scale
extract count, weight(g),

macro, micro, calories track by photo, barcode
Navigate to meal item after scanning barcode

- [ ]

I want a diet tracker app for iOS and android using expo

before taking user input, ask if user have a tape measure. if not, "skip, remind me later" (sends a push notification in 4 hours)

1. user input:
   Screen 1:
   a. sex (male/female) - toggle
   b. date of birth (dd/mm/yyyy) - wheel selector
   Screen 2:
   c. height(ft'inch/cm) - large, satisfying slider UI
   d. weight(kg/lb) - large, satisfying slider UI
   Screen 3:
   for e, f, g - show clean, minimalist silhouette illustration of a where to measure
   e. neck (cm) -
   male: just below adam's apple
   female: narrowest point of the neck
   f. waist (cm) -
   male: horizontally directly over the navel (belly button)
   female: horizontally at the narrowest point of the abdomen
   g. hip (cm) -
   male/female: horizontally at the widest part of the hips and buttocks.
   Screen 4: Activity Level
   h. activity level (slide-selector)

- (desk icon) sedentary: little or no physical activity, desk job or minimal movement throughout the day. eg: office work, watching tv and minimal walking.
- (walking icon) lightly active: a jobthat involves some physical activity or light intensity exercise 1-3 days per week. eg: light walking, casual biking, or household chores
- (dumbbell icon) moderately active: jobs that keep you on your feet most of the day, or moderate intensity exercise 3-5 days per week. eg: gym session, running, or active jobs like retail
- (fire/lightning icon) very active: a very physical job, very hard exercise, or physical training. eg: pro-athelete, military training, or jobs with continous high physical activity.
  Screen 5:
  i. goal (large, selectable cards) - if both, show a small animated badge that says "Recomposition Mode Activated"
- fat loss
  options: 0.25 kg/week (slow), 0.5 kg/week (moderate), 1 kg/week (aggressive)
- muscle gain
  Screen 6:
  j. dietary preference(vegan/vegetarian) - wheel selector

Once they hit submit, do not instantly snap to the dashboard. Show a 2-3 second loading screen with dynamic texts

2.  user information:

Top Header: A horizontal progress bar for Total Calories. (e.g., "1,200 / 2,400 kcal").

The "Non-Negotiable" Ring: A prominent, bold circular progress bar dedicated entirely to Protein. Underneath it, put their target (e.g., "Target: 160g. Your muscle depends on this.").

The "Flexible" Pool: Below the protein, show a combined visual for Fats and Carbs. You could label this "Energy Pool". Since you are letting these float, simply show how many calories they have left to spend on either carbs or fats.

Bottom Navigation:

Home (Dashboard)

Log Food (Large, prominent '+' button in the center)

Body (Where they update their measurements and weight)

Settings

a. body status - body shape, estimated body fat
Men: BFP = 495/(1.0324 - 0.19077*log10(waist-neck) + 0.15456*log10(height)) - 450
Women: $BFP = 495/(1.29579 - 0.35004*log10(waist+hip-neck) + 0.22100*log10(height)) - 450
LBM = Weight _ (1 - BFP)
BMR = 370 + (21.6 _ LBM(kg))

b. TDEE - total daily energy expenditure
Men: BMR = (10 _ Weight) + (6.25 _ Height) - (5 _ Age) + 5
Women: BMR = (10 _ Weight) + (6.25 _ Height) - (5 _ Age) - 161
TDEE = BMR \* (Sedentary = 1.2, Lightly Active = 1.375, Moderately Active = 1.55, Very Active = 1.725)

c. daily target calories, protien - according to goal

diet tracker
raw ingrideient photo with food scale
extract count, weight(g),

macro, micro, calories track by photo, barcode
