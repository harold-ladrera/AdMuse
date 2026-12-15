import { z } from "zod";

/** Postgres's unique violation, as Prisma 8 reports it. */
export function isUniqueViolation(error: unknown): boolean {
  return z.object({ sqlState: z.literal("23505") }).safeParse(error).success;
}
