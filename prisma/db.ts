import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d";
import contractJson from "./contract.json" with { type: "json" };

function createClient() {
  return postgres({
    contract: contractFromJson<Contract>(contractJson),
    url: process.env.DATABASE_URL,
    poolOptions: { connectionTimeoutMillis: 10_000 },
  });
}

// One client on globalThis, or every hot reload in dev opens new connections.
const globalForDb = globalThis as unknown as { db?: ReturnType<typeof createClient> };

/** The app's only database client. It connects on the first query. */
export const db = globalForDb.db ?? createClient();
if (process.env.NODE_ENV !== "production") globalForDb.db = db;
