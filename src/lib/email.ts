// Sends an e-mail through Resend. Needs RESEND_API_KEY set on the server.
// Returns true if Resend accepted it. Never throws.
const FROM = process.env.EMAIL_FROM || "Rumrunners <noreply@rumrunners.uk>";

export async function sendEmail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error("RESEND_API_KEY is not set, e-mail not sent.");
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [to], subject, html, text })
    });
    if (!res.ok) {
      console.error("Resend refused the e-mail:", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (e) {
    console.error("Could not reach Resend:", e);
    return false;
  }
}
