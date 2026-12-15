import "dotenv/config";
import { defineConfig as ormConfig, postgres17, postgresDriver } from "@prisma/orm-postgres/config";
import { definePrismaConfig } from "prisma/config";

export default definePrismaConfig({
  orm: ormConfig({
    // postgres17 because the database runs Postgres 17.
    contract: { path: "./prisma/contract.prisma", requiredCapabilities: [...postgres17, ...postgresDriver] },
    db: { connection: process.env.DATABASE_URL },
    migrations: { dir: "migrations" },
  }),
  skills: {
    agents: ["claude", "cursor", "agents", "devin"],
  },
});
