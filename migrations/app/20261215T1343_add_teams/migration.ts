#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/6d0afcf26069873fb548520bb9b28105892295d7c05a2bac9b6be82baa6711c6/contract';
import endContract from '../../snapshots/6d0afcf26069873fb548520bb9b28105892295d7c05a2bac9b6be82baa6711c6/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e6267779ae021ff3ffcb615f75ed04945ac7d89d5637fb59cefe3f1e3ee193a9/contract';
import startContract from '../../snapshots/e6267779ae021ff3ffcb615f75ed04945ac7d89d5637fb59cefe3f1e3ee193a9/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, sql } from '@prisma/orm-postgres/migration';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

// Only builds queries. It never connects.
const client = postgres({ contract: contractFromJson<End>(endContract) });
const { sql: db, contract } = client;

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      ...this.renameColumn({
        schema: 'public',
        table: 'Chat',
        column: 'userId',
        to: 'workspaceId',
      }),
      ...this.renameColumn({
        schema: 'public',
        table: 'Asset',
        column: 'userId',
        to: 'workspaceId',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Chat',
        constraint: 'Chat_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_chatId_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropIndex({ schema: 'public', table: 'Chat', index: 'chat_list_a3bc8456' }),
      this.addColumn({
        schema: 'public',
        table: 'Message',
        column: col('senderId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Generation',
        column: col('workspaceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      // Every chat so far is Personal, and a Personal workspace id is the user's id.
      this.dataTransform(contract, 'backfill-Generation-workspaceId', {
        backfillsColumn: { schema: 'public', table: 'Generation', column: 'workspaceId' },
        check: () => db.public.Generation.select('id').where((f, fns) => fns.eq(f.workspaceId, null)).limit(1),
        run: () => db.public.Generation.update((row) => ({ workspaceId: row.userId })).where((f, fns) => fns.eq(f.workspaceId, null)),
      }),
      // Raw SQL, agreed with the user: the builder can't set a column from another table (prisma/orm#30489).
      // It takes no input, and the typed check below fails the migration if a prompt is left without a sender.
      this.dataTransform(contract, 'backfill-Message-senderId', {
        check: () =>
          db.public.Message.select('id')
            .where((f, fns) => fns.and(fns.eq(f.role, 'user'), fns.eq(f.senderId, null)))
            .limit(1),
        run: () => client.raw.sql`
          UPDATE "public"."Message" AS m SET "senderId" = c."workspaceId"
          FROM "public"."Chat" AS c
          WHERE c."id" = m."chatId" AND m."role" = 'user' AND m."senderId" IS NULL`.affectedCount(),
      }),
      this.setNotNull({ schema: 'public', table: 'Generation', column: 'workspaceId' }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Chat',
        constraint: 'chat_workspace_e85dfdfb',
        expression: sql`starts_with("workspaceId", 'user_') OR starts_with("workspaceId", 'org_')`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Message',
        constraint: 'message_sender_a015c1a7',
        expression: sql`("role" = 'user') = ("senderId" IS NOT NULL)`,
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'chat_list_990f6c1e',
        expression: sql`"workspaceId", "updatedAt" DESC`,
        extras: { where: sql`"deletedAt" IS NULL` },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_chatId_workspaceId_fkey',
          columns: ['chatId', 'workspaceId'],
          references: { schema: 'public', table: 'Chat', columns: ['id', 'workspaceId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_senderId_fkey',
          columns: ['senderId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
