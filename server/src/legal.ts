/**
 * The privacy policy and terms of use, served as plain HTML pages at
 * /legal/privacy and /legal/terms so the app, the store listings and the Play
 * Data Safety form can all link to one public URL.
 *
 * Written for the India test (Digital Personal Data Protection Act, 2023).
 * DRAFT: have it reviewed by a lawyer before the public launch, and keep it in
 * step with what the app actually collects (lib/analytics, lib/monitoring,
 * lib/health, lib/sync).
 */

const UPDATED = "6 December 2026";

export type LegalPage = "privacy" | "terms";

export function legalPage(page: LegalPage, contactEmail: string): string {
  const contact = contactEmail
    ? `<a href="mailto:${escapeHtml(contactEmail)}">${escapeHtml(contactEmail)}</a>`
    : "the support email on Ripe's app store page";
  return page === "privacy" ? privacy(contact) : terms(contact);
}

function privacy(contact: string): string {
  return layout(
    "Ripe Privacy Policy",
    `
<p>Ripe is a nutrition and fitness app. This policy explains what personal data Ripe collects, why, who it is shared with, and the rights you have under India's Digital Personal Data Protection Act, 2023 and other laws that apply to you.</p>

<h2>What we collect</h2>
<ul>
  <li><b>Account.</b> A random account ID. If you sign in, your email address, or the ID Apple or Google gives us. You can use Ripe without signing in.</li>
  <li><b>What you log.</b> Meals and the foods in them, meal photos you take or choose, water, workouts, routines, meal and workout plans, recipes and shopping lists.</li>
  <li><b>Your profile.</b> Age, sex, height, weight, body measurements, activity level, goals, diet (for example vegetarian or Jain), allergies, budget and kitchen equipment. Ripe uses these to work out your calorie and nutrient targets and plans.</li>
  <li><b>Health Connect (Android, only if you allow it).</b> Ripe reads steps, active calories, exercise sessions and weight, and writes the meals you log as nutrition records. You can turn this off at any time in Health Connect.</li>
  <li><b>Feedback and reports</b> that you send from the app, along with the app version.</li>
  <li><b>Usage and diagnostics.</b> Which screens and features are used, and crash reports with device type and OS version. We also record app sessions (session replay) to find confusing screens; text you type and images are masked in these recordings.</li>
</ul>

<h2>Why we use it</h2>
<ul>
  <li>To provide the app: recognise the food in your photos, calculate nutrients, make plans, and keep your data in sync across your devices.</li>
  <li>To fix bugs and improve Ripe, using diagnostics, usage data and your corrections to meal recognition.</li>
  <li>To handle subscriptions, if you buy one.</li>
</ul>
<p>We don't sell your personal data or use it for advertising.</p>

<h2>Who we share it with</h2>
<p>Only with service providers that run parts of Ripe for us, and only what they need:</p>
<ul>
  <li><b>Google (Gemini API):</b> meal photos and the text of meal corrections, to recognise food.</li>
  <li><b>Render:</b> hosting for our servers and database (Singapore region).</li>
  <li><b>PostHog:</b> usage analytics and masked session recordings.</li>
  <li><b>Sentry:</b> crash and error reports.</li>
  <li><b>RevenueCat, Google Play and the App Store:</b> subscriptions and payments. We never see your card details.</li>
  <li><b>Resend:</b> sending sign-in codes to your email.</li>
</ul>
<p>Some of these providers process data outside India. We also share data if the law requires it.</p>

<h2>Health information</h2>
<p>Ripe gives general nutrition and fitness information. It is not a medical service, and it doesn't diagnose, treat or prevent any condition. Data from Health Connect is used only to show your activity and progress in Ripe. It is not used for advertising and is not shared except as described above.</p>

<h2>How long we keep it</h2>
<p>Until you delete your account. Deleting your account (Settings &gt; Account &gt; Delete account) removes your logs, profile, photos and synced data from our servers. Feedback, food reports and meal corrections you sent are kept without any link to you. Backups are overwritten within 30 days.</p>

<h2>Your rights</h2>
<ul>
  <li><b>Access and copy:</b> Settings &gt; Export my data gives you a file with everything Ripe holds about you.</li>
  <li><b>Correction:</b> edit your profile and logs in the app.</li>
  <li><b>Deletion:</b> delete your account in the app.</li>
  <li><b>Withdraw consent:</b> turn off Health Connect, notifications or sign in again as a guest at any time.</li>
  <li><b>Grievances:</b> write to ${contact}. We reply within 30 days. If you're not satisfied, you can complain to the Data Protection Board of India.</li>
</ul>

<h2>Children</h2>
<p>Ripe is not meant for anyone under 18. We don't knowingly collect data from children. If you think a child has given us data, contact us and we will delete it.</p>

<h2>Security</h2>
<p>Data is encrypted in transit (HTTPS), and access to our servers is restricted. No system is perfectly secure, but we will tell you and the authorities about a breach as the law requires.</p>

<h2>Changes</h2>
<p>If we change this policy in a way that matters, we will tell you in the app before the change applies.</p>

<h2>Contact</h2>
<p>Questions, data requests or grievances: ${contact}.</p>
`
  );
}

function terms(contact: string): string {
  return layout(
    "Ripe Terms of Use",
    `
<p>By using Ripe you agree to these terms. If you don't agree, please don't use the app.</p>

<h2>Not medical advice</h2>
<p>Ripe gives general information about food, nutrition and exercise. Calorie and nutrient numbers, body estimates, goals, meal plans and workout plans are estimates and may be wrong. Ripe is not a doctor or dietitian and does not diagnose or treat any condition. Talk to a qualified professional before changing your diet or exercise, especially if you are pregnant or breastfeeding, under 18, have or had an eating disorder, or have diabetes, heart, kidney or any other medical condition. Stop exercising and get help if you feel pain, dizziness or shortness of breath.</p>

<h2>Food recognition</h2>
<p>Food recognised from photos is identified by an AI model and can be wrong, including the foods, their amounts, and allergens. Always check what's logged. Don't rely on Ripe to avoid allergens.</p>

<h2>Your account</h2>
<p>You must be 18 or older. You're responsible for what you log and for keeping access to your account (your email or Apple or Google sign-in) secure. Don't misuse Ripe: no reverse engineering, automated access, or uploading content that is illegal or not yours.</p>

<h2>Subscriptions</h2>
<p>Ripe is free during its test in India. If paid plans are offered later, prices and terms will be shown before you buy. Purchases are made through Google Play or the App Store and follow their refund rules; cancel at any time in your store account.</p>

<h2>Your content</h2>
<p>You own what you log and the photos you take. You let us store and process it to run Ripe for you, as described in the Privacy Policy.</p>

<h2>Availability and liability</h2>
<p>Ripe is provided "as is". We work to keep it running and accurate, but we don't promise it will be error free or always available. To the extent the law allows, we aren't liable for indirect losses, or for decisions you make based on the app's estimates.</p>

<h2>Changes and ending</h2>
<p>We may change these terms or the app. If a change matters, we'll tell you in the app. You can stop using Ripe and delete your account at any time.</p>

<h2>Law</h2>
<p>These terms are governed by the laws of India.</p>

<h2>Contact</h2>
<p>${contact}</p>
`
  );
}

function layout(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  body { font: 16px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; max-width: 720px; margin: 0 auto; padding: 24px 20px 64px; color: #111; background: #fff; }
  h1 { font-size: 28px; margin: 8px 0 4px; }
  h2 { font-size: 19px; margin-top: 32px; }
  .updated { color: #666; margin: 0 0 24px; }
  a { color: inherit; }
  @media (prefers-color-scheme: dark) { body { color: #eee; background: #000; } .updated { color: #999; } }
</style>
</head>
<body>
<h1>${title}</h1>
<p class="updated">Last updated ${UPDATED}</p>
${body}
</body>
</html>`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
