import { PublicError } from "../errors";

/** A setting accounts can't work without. Trips made without an account never need one. */
export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (value) return value;
  console.error(`${name} is not set, so accounts are unavailable.`);
  throw new PublicError("Accounts are not available right now.", 503);
}
