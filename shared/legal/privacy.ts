import { company } from "./company";

export const privacy = `# Privacy Policy

Last updated: ${company.updated}

Ripe is a food and training app run by ${company.name}, ${company.address} ("Ripe", "we"). This policy says what we collect, why, who else handles it, and how to control it.

## In short

- Most of what you enter is health information. We use it to run your plan.
- We don't sell your data, and we don't show ads.
- If you don't sign in, what you log is kept on your phone. Some features still send what they need to our server to give you an answer.
- If you sign in, your profile, meals, workouts, weigh-ins and plans are backed up to our servers.
- Progress photos and your period log stay on your phone. We never receive them.
- You can delete your account and its data in the app.

## What we collect

**What you tell us**

- About you: year of birth (and month, if we need it to check that you are 18), sex, height, weight, waist, hip and neck measurements or trouser size, body shape, goal, country and region.
- Health: conditions you choose to share (for example PCOS, thyroid, prediabetes, pregnancy or breastfeeding), menopause stage, skin concerns, injuries and allergies. You can leave these out.
- Food and training: diet, dislikes, fasting, cooking time, household, equipment, meals, water, workouts and weigh-ins.

**Your account**

- Your email address, and your name if Apple or Google gives it to us.
- Sign-in records: your IP address, the type of device or app, and when you signed in.

**What you send to a feature**

- Photos of meals, menus and food labels.
- Text you type or speak, recipe links, and questions to the coach.
- Corrections to a meal, food requests and problem reports.

**Subscription**

- Your plan, its status and when it ends. Apple, Google, Stripe or Razorpay take the payment. We never see your full card number.

**How the app is used**

- Screens you open, features you use, app version, device type, country, and crash and error reports.
- These reports can include your goal, diet, activity level, training focus, and the calories and macros of a meal you log.
- They don't include your email, what you typed, or your photos.
- This is off until you turn it on, when you first open Ripe or in **You → Account, data and help → Share how I use the app**. You can turn it off again there at any time.
- While it is off, our server only keeps counts that aren't linked to you, for example how many people signed up or paid, and technical error reports without your account.

**Health Connect (Android, only if you connect it)**

- Ripe can read your steps, active calories, workouts and weight, and write your meals. You choose each one.

## What stays on your phone

Progress photos, your period log, saved recipes, coach chats, water logs and reminders are not part of the backup. They are lost if you delete the app or change phones.

## Why we use it

| We use | To | Legal basis, where the law asks for one |
| --- | --- | --- |
| Profile, health and logs | Work out targets, build plans, adjust them and back them up | Your consent for health information; our contract with you for the rest |
| Photos, text and questions | Recognise food, read menus and labels, make recipes and answer you | Contract, and consent for health information |
| Email and sign-in records | Sign you in, send codes and protect accounts | Contract; our legitimate interest in security |
| Subscription details | Give you what you paid for | Contract; legal duties such as tax |
| App use and crash reports | Fix problems and improve Ripe | Your consent |

We don't make decisions about you that have legal or similarly serious effects without a person involved.

## AI features

Photos, meal descriptions, recipes and coach questions are sent to Google's Gemini service to get an answer. For the coach, we also send what it needs to answer you: your age, sex, height, weight, goal, targets, diet, allergies, injuries, conditions and skin concerns you shared, today's meals and water, and today's plan. We don't send your email address.

We use Gemini on paid terms, under which Google does not use this content to train its models.

## Spoken input

Your phone's own speech service, from Apple or Google, turns speech into text, and may do that on their servers. Ripe receives the text, not the recording.

## Who handles your data for us

| Who | What for |
| --- | --- |
| Google (Gemini) | AI features |
| ${company.hosting} | Servers, database and photo storage |
| Resend | Sending sign-in codes by email |
| Apple and Google | Sign-in, app stores and payments |
| RevenueCat | Keeping track of subscriptions |
| Stripe and Razorpay | Payments made on the web |
| PostHog | App use statistics, if you turn them on, and counts that aren't linked to you |
| Sentry | App crash reports, if you turn them on, and server error reports |

When you scan a barcode, we look the number up in Open Food Facts. It gets the barcode, not who you are.

We may also share data if the law requires it, to protect someone's safety, or if Ripe is sold or merged. If that happens we will tell you first, and this policy keeps applying to your data.

## Family

If you join a family in Ripe:

- Everyone in it sees the name you chose.
- The head of the family sees how your day is going: meals logged, calories, protein and water as a percentage, workouts and your streak. You can turn this off in **You → Family → Show my day to the head**.
- Whoever cooks sees your planned dishes and portions.
- Your weight, measurements, periods and health conditions are never shared.

## Health Connect data

Ripe uses data from Health Connect only for the features you see: showing your activity and updating your weight trend. Weigh-ins from Health Connect are added to your log, so they are backed up if you sign in, and your current weight may be sent with a coach question. We don't sell Health Connect data or use it for ads or credit decisions, and people don't read it unless you ask us for help, or it is needed for security or by law.

The use of information received from Health Connect will adhere to the Health Connect Permissions policy, including the Limited Use requirements.

## How long we keep it

| Data | Kept for |
| --- | --- |
| Account and backup | Until you delete your account |
| Meal photos | Read, then not kept. If a feature does need to store one, up to 7 days |
| Meal corrections, food requests and food problem reports (not linked to your account) | 90 days |
| Shared food lookups | About 30 days |
| Sign-in sessions | Up to 30 days after you last use them |
| App use statistics and crash reports | Up to 12 months |
| Payment records | As long as tax law requires |

When you delete your account, the account and its backup are removed right away. Copies in server backups are removed within 30 days. We keep a scrambled code made from your email, with how many free AI uses you had, so that free use can't be reset by signing up again. It contains no health information and doesn't show your email. Deleting your account does not remove earlier statistics at PostHog or Sentry, or records held by the payment companies. Write to us and we will ask for those to be removed where the law allows it.

## Your choices and rights

In the app you can:

- see and change your details: **You → Goal**
- turn usage statistics on or off, or erase this phone's data: **You → Account, data and help**
- delete your account: **You → Account, data and help → Delete account**
- disconnect Health Connect, leave a family or delete your period log

Depending on where you live, you can also ask for a copy of your data, ask us to correct or delete it, object to or limit how we use it, and withdraw your consent. In India, you can also name someone to use these rights for you. Write to ${company.privacyEmail}. We may ask you to prove the account is yours, and we answer within 30 days.

If you withdraw consent for health information, Ripe can't make a plan for you, because the plan is built from it.

You can also complain to the data protection authority where you live: for example the Data Protection Board of India, the Information Commissioner's Office in the UK, or your national authority in the EU.

## Moving data between countries

The companies above may handle your data outside your country, including in the United States. Where the law asks for it, we use approved safeguards, such as standard contractual clauses.

## Security

Data is encrypted while it travels between the app and our servers, and other users can't open your account data. No system is perfectly safe. If a breach affects you, we will tell you and the authorities as the law requires.

## Age

Ripe is only for people aged 18 and over. If you think someone younger has an account, tell us and we will delete it.

## Changes

If we change this policy in a way that matters to you, we will tell you in the app before it takes effect.

## Contact

- Privacy questions: ${company.privacyEmail}
- Grievance officer (India): ${company.grievanceOfficer}, ${company.privacyEmail}, ${company.address}
- Representative in the EU and UK, if one is needed: ${company.euRepresentative}
`;
