import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins/magic-link";
import { PublicError } from "../errors";
import { getDb } from "./db";
import { sendSignInEmail } from "./email";
import { requiredEnv } from "./env";
import { deletePendingLinks } from "./pendingLinks";
import * as schema from "./schema";

const LINK_MINUTES = 10;
const REQUIRED_SETTINGS = [
  "DATABASE_URL",
  "BETTER_AUTH_URL",
  "BETTER_AUTH_SECRET",
  "RESEND_API_KEY",
  "EMAIL_FROM",
];

export const accountsAvailable = () =>
  REQUIRED_SETTINGS.every((name) => process.env[name]);
export const googleAvailable = () => "google" in googleProvider();

function googleProvider() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { google: { clientId, clientSecret } } : {};
}

const createAuth = () =>
  betterAuth({
    appName: "Wanderboard",
    baseURL: requiredEnv("BETTER_AUTH_URL"),
    secret: requiredEnv("BETTER_AUTH_SECRET"),
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema,
      // So that deleting an account removes all of it or nothing.
      transaction: true,
    }),
    // In the database, so that every server instance shares the counts.
    rateLimit: { storage: "database" },
    account: { encryptOAuthTokens: true },
    // Better Auth allows this only within a day of signing in. Trips and saved places go with the user.
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: ({ email }) => deletePendingLinks(email),
      },
    },
    socialProviders: googleProvider(),
    plugins: [
      magicLink({
        expiresIn: LINK_MINUTES * 60,
        storeToken: "hashed",
        sendMagicLink: ({ email, url }) =>
          sendSignInEmail(email, url, LINK_MINUTES),
      }),
    ],
  });

let auth: ReturnType<typeof createAuth> | undefined;
export const getAuth = () => (auth ??= createAuth());

/** The signed-in user's id. Every route that touches account data starts here. */
export async function requireUserId(req: Request): Promise<string> {
  const session = await getAuth().api.getSession({ headers: req.headers });
  if (!session) throw new PublicError("Sign in first", 401);
  return session.user.id;
}
