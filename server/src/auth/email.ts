/** Delivers sign-in codes. */
export type Mailer = (to: string, code: string) => Promise<void>;

/**
 * Uses Resend when an API key is configured; otherwise prints the code to the
 * server log, which is all development needs.
 */
export function createMailer(options: { resendApiKey?: string; from: string }): Mailer {
  const { resendApiKey, from } = options;

  if (!resendApiKey) {
    return (to, code) => {
      console.log(`[auth] sign-in code for ${to}: ${code}`);
      return Promise.resolve();
    };
  }

  return async (to, code) => {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to,
        subject: `Your Ripe code: ${code}`,
        text: `Your Ripe sign-in code is ${code}. It expires in 10 minutes.\n\nIf you didn't ask for it, ignore this email.`,
      }),
    });
    if (!response.ok) {
      throw new Error(`Resend returned HTTP ${response.status}`);
    }
  };
}
