import type { Pool } from "pg";
import { afterEach, expect, it, vi } from "vitest";
import { getDb } from "@/lib/server/db";

afterEach(() => vi.unstubAllEnvs());

it("survives the database closing an idle connection", () => {
  vi.stubEnv("DATABASE_URL", "postgres://test");
  const { $client: pool } = getDb() as unknown as { $client: Pool };
  // Node ends the process when nothing listens for an "error" event.
  expect(() => pool.emit("error", new Error("terminated"))).not.toThrow();
});
