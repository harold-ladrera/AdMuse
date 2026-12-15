#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/6d0afcf26069873fb548520bb9b28105892295d7c05a2bac9b6be82baa6711c6/contract';
import startContract from '../../snapshots/6d0afcf26069873fb548520bb9b28105892295d7c05a2bac9b6be82baa6711c6/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/df132410ebfe20ae3b26e3dfdfb53b49a4a89394c9609449c59cf202fe6d7f4c/contract';
import endContract from '../../snapshots/df132410ebfe20ae3b26e3dfdfb53b49a4a89394c9609449c59cf202fe6d7f4c/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

// Only builds queries. It never connects.
const client = postgres({ contract: contractFromJson<End>(endContract) });

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      ...this.renameColumn({
        schema: 'public',
        table: 'UsagePeriod',
        column: 'userId',
        to: 'workspaceId',
      }),
      ...this.renameColumn({
        schema: 'public',
        table: 'CreditEntry',
        column: 'userId',
        to: 'workspaceId',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_userId_periodStart_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'UsagePeriod',
        constraint: 'UsagePeriod_userId_fkey',
        kind: 'foreignKey',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'UsagePeriod',
        constraint: 'usage_period_workspace_e85dfdfb',
        expression: sql`starts_with("workspaceId", 'user_') OR starts_with("workspaceId", 'org_')`,
      }),
      // A job made in a team pointed at its sender's month. It now needs a month of the team, with nothing used:
      // those jobs were never charged. Raw SQL, because the builder has no NOT EXISTS over two columns.
      this.dataTransform(client.contract, 'add-team-months', {
        check: () => client.raw.sql`
          SELECT g."id" FROM "public"."Generation" AS g
          LEFT JOIN "public"."UsagePeriod" AS p ON p."workspaceId" = g."workspaceId" AND p."periodStart" = g."periodStart"
          WHERE p."workspaceId" IS NULL LIMIT 1`.returnsRow({ id: 'pg/uuid@1' }),
        run: () => client.raw.sql`
          INSERT INTO "public"."UsagePeriod" ("workspaceId", "periodStart", "used")
          SELECT DISTINCT g."workspaceId", g."periodStart", 0 FROM "public"."Generation" AS g
          ON CONFLICT DO NOTHING`.affectedCount(),
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_workspaceId_periodStart_fkey',
          columns: ['workspaceId', 'periodStart'],
          references: {
            schema: 'public',
            table: 'UsagePeriod',
            columns: ['workspaceId', 'periodStart'],
          },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
