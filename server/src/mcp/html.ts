import type { McpScope } from "../../../shared/mcp";

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const SCOPE_LABELS: Record<McpScope, string> = {
  "nutrition:read": "Read your daily macro targets, recent meals, and history",
  "nutrition:write": "Log meals and workouts into your Ripe sync inbox",
  "plans:read": "Check meal feasibility, swaps, and recipes",
  "billing:checkout": "Create a secure Ripe Pro web checkout link when requested",
};

function pageShell(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — Ripe</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #faf9f6; color: #18181b; margin: 0; padding: 32px 16px; display: flex; justify-content: center; }
    main { max-width: 440px; width: 100%; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 28px; box-shadow: 0 2px 10px rgba(0,0,0,0.04); }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; line-height: 1.5; color: #52525b; margin: 0 0 16px; }
    ul { padding-left: 18px; margin: 0 0 20px; font-size: 14px; color: #27272a; }
    li { margin-bottom: 8px; }
    .actions { display: flex; gap: 10px; }
    button, a.btn { flex: 1; text-align: center; text-decoration: none; font-size: 14px; font-weight: 600; padding: 11px 16px; border-radius: 10px; border: 1px solid #18181b; cursor: pointer; }
    .primary { background: #18181b; color: #ffffff; }
    .secondary { background: #ffffff; color: #18181b; border-color: #d4d4d8; }
    .note { font-size: 12px; color: #71717a; margin-top: 16px; }
  </style>
</head>
<body><main>${body}</main></body>
</html>`;
}

export function renderConsentPage(params: {
  clientName: string;
  userEmail: string;
  scopes: McpScope[];
  csrfToken: string;
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scopeString: string;
}): string {
  const scopeItems = params.scopes
    .map((scope) => `<li>${escapeHtml(SCOPE_LABELS[scope])}</li>`)
    .join("");
  const hiddenFields = [
    ["csrf_token", params.csrfToken],
    ["client_id", params.clientId],
    ["redirect_uri", params.redirectUri],
    ["state", params.state],
    ["code_challenge", params.codeChallenge],
    ["code_challenge_method", params.codeChallengeMethod],
    ["scope", params.scopeString],
  ]
    .map(([name, val]) => `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(val)}" />`)
    .join("");

  return pageShell(
    `Connect ${params.clientName}`,
    `<h1>Connect ${escapeHtml(params.clientName)} to Ripe</h1>
    <p>Signed in as <strong>${escapeHtml(params.userEmail)}</strong>. Allow this assistant to:</p>
    <ul>${scopeItems}</ul>
    <form method="POST" action="/oauth/authorize">
      ${hiddenFields}
      <div class="actions">
        <button class="secondary" type="submit" name="decision" value="deny">Cancel</button>
        <button class="primary" type="submit" name="decision" value="allow">Allow access</button>
      </div>
    </form>
    <p class="note">You can revoke access anytime from your Ripe account settings. External logs sync safely to your phone without overwriting offline entries.</p>`,
  );
}

export function renderSignInRequiredPage(options?: {
  googleOAuth?: boolean;
  appleOAuth?: boolean;
  returnTo?: string;
}): string {
  const nextParam = options?.returnTo ? encodeURIComponent(options.returnTo) : "";
  const socialButtons = [
    options?.googleOAuth
      ? `<a class="btn secondary" href="/oauth/social?provider=google&next=${nextParam}">Continue with Google</a>`
      : "",
    options?.appleOAuth
      ? `<a class="btn primary" href="/oauth/social?provider=apple&next=${nextParam}">Continue with Apple</a>`
      : "",
  ]
    .filter(Boolean)
    .join("");
  const socialBlock = socialButtons
    ? `<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">${socialButtons}</div>
       <p class="note" style="text-align:center;margin:0 0 12px;">or continue with email</p>`
    : "";

  return pageShell(
    "Sign in to Ripe",
    `<h1>Sign in to Ripe</h1>
    <p>Create or connect your Ripe account in seconds to get your personalized 21-day diet and workout plan.</p>
    ${socialBlock}
    <form id="otp-form" style="display:flex;flex-direction:column;gap:10px;">
      <input id="email" type="email" required placeholder="you@example.com" style="padding:10px 12px;border:1px solid #d4d4d8;border-radius:10px;font-size:14px;" />
      <button id="send-btn" class="primary" type="submit">Send sign-in code</button>
    </form>
    <form id="verify-form" style="display:none;flex-direction:column;gap:10px;margin-top:12px;">
      <input id="otp" type="text" inputmode="numeric" required placeholder="6-digit code" style="padding:10px 12px;border:1px solid #d4d4d8;border-radius:10px;font-size:14px;" />
      <button id="verify-btn" class="primary" type="submit">Verify &amp; continue</button>
    </form>
    <p id="status" class="note"></p>
    <script>
      const statusEl = document.getElementById("status");
      const otpForm = document.getElementById("otp-form");
      const verifyForm = document.getElementById("verify-form");
      let currentEmail = "";
      otpForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        currentEmail = document.getElementById("email").value.trim();
        statusEl.textContent = "Sending code...";
        const res = await fetch("/api/auth/email-otp/send-verification-otp", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: currentEmail, type: "sign-in" }),
        });
        if (!res.ok) { statusEl.textContent = "Could not send code. Check your email and try again."; return; }
        statusEl.textContent = "Code sent! Check your email.";
        verifyForm.style.display = "flex";
      });
      verifyForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const otp = document.getElementById("otp").value.trim();
        statusEl.textContent = "Verifying...";
        const res = await fetch("/api/auth/sign-in/email-otp", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: currentEmail, otp }),
        });
        if (!res.ok) { statusEl.textContent = "Invalid or expired code."; return; }
        window.location.reload();
      });
    </script>`,
  );
}

export function renderCheckoutReturnPage(params: {
  status: "success" | "cancel";
  safeReturnUrl?: string;
}): string {
  const isSuccess = params.status === "success";
  const heading = isSuccess ? "Payment received" : "Checkout cancelled";
  const description = isSuccess
    ? "Thank you! As soon as your payment finishes confirming, Ripe Pro unlocks automatically on your assistant and on the Ripe mobile app (sign in with the same email)."
    : "No charge was made. You can continue using Ripe's free tools or try upgrading again anytime.";
  const returnButton = params.safeReturnUrl
    ? `<div class="actions"><a class="btn primary" href="${escapeHtml(params.safeReturnUrl)}">Return to assistant</a></div>`
    : "";

  return pageShell(
    heading,
    `<h1>${escapeHtml(heading)}</h1>
    <p>${escapeHtml(description)}</p>
    ${returnButton}
    <p class="note">You may safely close this tab after returning.</p>`,
  );
}
