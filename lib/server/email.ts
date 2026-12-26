import { requestJson } from "../providers/request";
import { requiredEnv } from "./env";

export async function sendSignInEmail(
  to: string,
  url: string,
  validMinutes: number,
): Promise<void> {
  await requestJson("Email", "https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${requiredEnv("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: requiredEnv("EMAIL_FROM"),
      to,
      subject: "Sign in to Wanderboard",
      text: `Open this link to sign in to Wanderboard:\n\n${url}\n\nIt works once, for ${validMinutes} minutes. If you didn't ask for it, you can ignore this email.`,
    }),
  });
}
