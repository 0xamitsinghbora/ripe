import { company } from "./company";

export const terms = `# Terms of Use

Last updated: ${company.updated}

These terms are an agreement between you and ${company.name}, ${company.address} ("Ripe", "we"). By using Ripe you accept them. If you don't agree, please don't use the app.

## 1. Ripe is not medical advice

Ripe gives general information about food and exercise. It is not a medical device, and it does not diagnose, treat or prevent any condition. It does not replace a doctor or dietitian.

**Talk to your doctor before you start or change a plan if you:**

- are pregnant, breastfeeding or trying to conceive
- have diabetes, heart, kidney or thyroid disease, or any other condition
- take medicine that food, fasting or exercise can affect
- have or have had an eating disorder
- are injured or recovering from surgery

Stop exercising and get medical help if you feel chest pain, faintness or unusual shortness of breath. Never ignore medical advice because of something in Ripe. In an emergency, call your local emergency number.

## 2. Numbers are estimates

Calories, nutrients, portion sizes, body estimates, timelines and prices are estimates. AI features can be wrong, including about what is in a photo or on a menu.

**Allergies:** don't rely on Ripe to tell you whether a food is safe. Always check the label, and ask whoever made the food.

We don't promise any particular result, such as losing a certain amount of weight.

## 3. Who can use Ripe

You must be at least 18. Use your own, accurate details, because the plan is built from them.

## 4. Your account

You can use parts of Ripe without an account. If you make one, keep access to your email, Apple or Google account safe, because that is how you sign in. Tell us at ${company.supportEmail} if someone else has used your account.

## 5. Ripe Pro

Some features need Ripe Pro. The price, length and what is included are shown before you pay. Pro has a daily limit on AI features, shown on the same screen.

- **Plans that renew:** they renew at the price shown until you cancel. Cancel at least 24 hours before the period ends to avoid the next charge. Cancel where you bought it: in the App Store, in Google Play, or for web purchases by writing to ${company.supportEmail}.
- **Free trials:** where one is offered, you are charged when it ends unless you cancel before then.
- **One-time plans:** they end on the date shown and don't renew.
- **Deleting the app or your account:** this doesn't cancel a subscription bought in the App Store or Google Play. Cancel it there first. Subscriptions paid through Stripe are cancelled when you delete your account.
- **Price changes:** we tell you before a new price applies to your renewal, and you can cancel first.

**Refunds.** Apple and Google decide refunds for purchases made in their stores. For purchases made on the web: you can ask for a full refund within 7 days of the first payment. This doesn't limit your rights under the law, including any right to cancel where you live.

## 6. What you add

Your photos, notes and recipes stay yours. You let us store and process them only to run Ripe for you, and to check and improve how well it recognises food, as the [Privacy Policy](/privacy) explains. Only add things you have the right to use, including recipes you import.

## 7. Family

You choose whether to join a family and whether the head sees how your day is going. Only invite people who agree to it. Don't use the family features to control or pressure anyone about their food or body.

## 8. Fair use

Please don't:

- break the law, or harm other people, with Ripe
- try to get into other accounts or our systems
- copy data out of Ripe in bulk, resell it, or get around limits or payment
- use Ripe's AI features for anything other than your own food and training

We may limit or close an account that does this. If we can, we will tell you first and give you a chance to fix it.

## 9. Our side

Ripe, its design, its characters and its content belong to us or our partners. You may use them in the app for yourself. Barcode data comes from Open Food Facts, under the Open Database License. Other food data comes from public food composition tables.

## 10. Changes to Ripe and to these terms

We may add, change or remove features. If we remove something important that you paid for, we refund the time you haven't used. If we change these terms in a way that matters, we tell you in the app before it takes effect. You can stop using Ripe if you don't agree.

## 11. Ending

You can stop at any time and delete your account in **You → Account, data and help**. Once your account is deleted, we can't restore it.

## 12. If something goes wrong

We run Ripe with reasonable care, but we can't promise that it will always work or be free of mistakes. As far as the law allows:

- we are not responsible for losses we could not reasonably have expected, or that come from using Ripe against these terms
- our total responsibility to you is limited to what you paid us in the last 12 months

Nothing here limits responsibility that the law doesn't let us limit, such as for death or injury caused by our carelessness, or for fraud, or your rights as a consumer.

## 13. Law and disputes

Please write to us first at ${company.supportEmail}, because most problems can be solved that way. These terms follow the law of ${company.law}, and disputes go to the courts of ${company.courts}. If you are a consumer, you keep the protection of the law where you live, and can use your local courts.

## 14. Apple and Google

If you got Ripe from the App Store or Google Play, your agreement is with us, not with Apple or Google. They are not responsible for the app, its support or any claims about it. Apple and its subsidiaries may enforce these terms against you for the App Store version.

## Contact

${company.name}, ${company.address}, ${company.supportEmail}
`;
