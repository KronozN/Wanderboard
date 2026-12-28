import { requestJSON, RequestError } from "./client";

export interface Account {
  /** False when the server has no accounts set up. */
  available: boolean;
  /** Whether signing in with Google is offered. */
  google: boolean;
  /** Whether trips are checked in the background, so that emails can be offered. */
  alerts: boolean;
  user: { email: string } | null;
}
export const NO_ACCOUNT: Account = {
  available: false,
  google: false,
  alerts: false,
  user: null,
};

/** Where an email link or Google sends people back to. */
const RETURN_TO = {
  callbackURL: "/trips",
  errorCallbackURL: "/sign-in?failed=1",
};

export const fetchAccount = () => requestJSON<Account>("/api/account");

export async function emailSignInLink(email: string): Promise<void> {
  await requestJSON("/api/auth/sign-in/magic-link", {
    method: "POST",
    body: { email, ...RETURN_TO },
  });
}

export async function goToGoogleSignIn(): Promise<void> {
  const { url } = await requestJSON<{ url: string }>(
    "/api/auth/sign-in/social",
    { method: "POST", body: { provider: "google", ...RETURN_TO } },
  );
  window.location.assign(url);
}

export async function signOut(): Promise<void> {
  await requestJSON("/api/auth/sign-out", { method: "POST", body: {} });
  // A full load clears everything the page still holds about the account.
  window.location.assign("/");
}

const alertsUrl = (tripId: string) => `/api/trips/${tripId}/alerts`;

export const fetchTripAlerts = async (tripId: string) =>
  (await requestJSON<{ on: boolean }>(alertsUrl(tripId))).on;

export async function setTripAlerts(
  tripId: string,
  on: boolean,
): Promise<void> {
  await requestJSON(alertsUrl(tripId), { method: "PUT", body: { on } });
}

const SIGN_IN_AGAIN =
  "To protect your account, this needs a recent sign-in. Sign out, sign in again and retry.";

export async function deleteAccount(): Promise<void> {
  try {
    await requestJSON("/api/auth/delete-user", { method: "POST", body: {} });
  } catch (e) {
    if (e instanceof RequestError && e.code === "SESSION_EXPIRED")
      throw new Error(SIGN_IN_AGAIN);
    throw e;
  }
  window.location.assign("/account?deleted=1");
}
