#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/e6267779ae021ff3ffcb615f75ed04945ac7d89d5637fb59cefe3f1e3ee193a9/contract';
import endContract from '../../snapshots/e6267779ae021ff3ffcb615f75ed04945ac7d89d5637fb59cefe3f1e3ee193a9/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'Asset',
        columns: [
          col('bytes', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('chatId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('cloudinaryAssetId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('format', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('generationId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('headline', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('headlinePosition', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('height', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('parentId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('publicId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('width', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Asset_headlinePosition_check_afa44624',
            sql`"headlinePosition" IN ('top', 'middle', 'bottom')`,
          ),
          checkExpression('Asset_kind_check_bf75e2dc', sql`"kind" IN ('upload', 'generated')`),
          checkExpression(
            'asset_generated_has_job_ac12cbac',
            sql`("kind" = 'generated') = ("generationId" IS NOT NULL)`,
          ),
          checkExpression(
            'asset_headline_pair_f4a6a90c',
            sql`("headline" IS NULL) = ("headlinePosition" IS NULL)`,
          ),
          checkExpression(
            'asset_headline_valid_19aa4636',
            sql`"headline" IS NULL OR ("kind" = 'generated' AND char_length("headline") BETWEEN 1 AND 80)`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Chat',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deletedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('selectedAssetId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'CreditEntry',
        columns: [
          col('amount', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('generationId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('periodStart', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('reason', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'CreditEntry_reason_check_1b17121b',
            sql`"reason" IN ('charge', 'refund')`,
          ),
          checkExpression(
            'credit_entry_amount_sign_eeee7dc0',
            sql`("reason" = 'charge' AND "amount" > 0) OR ("reason" = 'refund' AND "amount" < 0)`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Generation',
        columns: [
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('chatId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('cost', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('failureCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('finishedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('idempotencyKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('messageId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('periodStart', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('prompt', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('providerTaskId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('retryOfId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('sourceAssetId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('startedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Generation_action_check_b767a645',
            sql`"action" IN ('generate', 'edit', 'background', 'remove', 'fill')`,
          ),
          checkExpression(
            'Generation_status_check_d0e38641',
            sql`"status" IN ('queued', 'running', 'succeeded', 'failed')`,
          ),
          checkExpression('generation_cost_positive_cfcee0f7', sql`"cost" > 0`),
          checkExpression(
            'generation_failure_code_b7cfdce4',
            sql`("status" = 'failed') = ("failureCode" IS NOT NULL)`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Message',
        columns: [
          col('chatId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('photoAssetId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('position', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('role', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('text', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('Message_role_check_207dfd80', sql`"role" IN ('user', 'assistant')`),
          checkExpression(
            'message_user_text_length_e6d06abd',
            sql`"role" <> 'user' OR char_length("text") BETWEEN 1 AND 500`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'UsagePeriod',
        columns: [
          col('periodStart', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('used', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['userId', 'periodStart']),
          checkExpression(
            'usage_period_first_day_4f1e68bd',
            sql`EXTRACT(DAY FROM "periodStart") = 1`,
          ),
          checkExpression('usage_used_not_negative_af2c0a2b', sql`"used" >= 0`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deletedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_cloudinaryAssetId_key',
        columns: ['cloudinaryAssetId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_generationId_key',
        columns: ['generationId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_id_chatId_key',
        columns: ['id', 'chatId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_publicId_key',
        columns: ['publicId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Chat',
        constraint: 'Chat_id_userId_key',
        columns: ['id', 'userId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'CreditEntry',
        constraint: 'CreditEntry_generationId_reason_key',
        columns: ['generationId', 'reason'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_id_chatId_key',
        columns: ['id', 'chatId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_providerTaskId_key',
        columns: ['providerTaskId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_retryOfId_key',
        columns: ['retryOfId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_userId_idempotencyKey_key',
        columns: ['userId', 'idempotencyKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Message',
        constraint: 'Message_chatId_position_key',
        columns: ['chatId', 'position'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Message',
        constraint: 'Message_id_chatId_key',
        columns: ['id', 'chatId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'asset_chat_53965835',
        columns: ['chatId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'chat_deleted_e6b91f63',
        columns: ['deletedAt'],
        extras: { where: sql`"deletedAt" IS NOT NULL` },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'chat_list_a3bc8456',
        expression: sql`"userId", "updatedAt" DESC`,
        extras: { where: sql`"deletedAt" IS NULL` },
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'credit_entry_period_6ead9c6a',
        columns: ['userId', 'periodStart'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'generation_message_3cdded8d',
        columns: ['messageId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'generation_one_live_fill_6829a3ed',
        columns: ['sourceAssetId'],
        extras: { where: sql`"action" = 'fill' AND "status" <> 'failed'`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'generation_queue_66d54f91',
        columns: ['status', 'createdAt'],
        extras: { where: sql`"status" IN ('queued', 'running')` },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_chatId_userId_fkey',
          columns: ['chatId', 'userId'],
          references: { schema: 'public', table: 'Chat', columns: ['id', 'userId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_generationId_chatId_fkey',
          columns: ['generationId', 'chatId'],
          references: { schema: 'public', table: 'Generation', columns: ['id', 'chatId'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_parentId_chatId_fkey',
          columns: ['parentId', 'chatId'],
          references: { schema: 'public', table: 'Asset', columns: ['id', 'chatId'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Chat',
        foreignKey: {
          name: 'Chat_selectedAssetId_id_fkey',
          columns: ['selectedAssetId', 'id'],
          references: { schema: 'public', table: 'Asset', columns: ['id', 'chatId'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Chat',
        foreignKey: {
          name: 'Chat_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CreditEntry',
        foreignKey: {
          name: 'CreditEntry_userId_periodStart_fkey',
          columns: ['userId', 'periodStart'],
          references: {
            schema: 'public',
            table: 'UsagePeriod',
            columns: ['userId', 'periodStart'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_chatId_userId_fkey',
          columns: ['chatId', 'userId'],
          references: { schema: 'public', table: 'Chat', columns: ['id', 'userId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_messageId_chatId_fkey',
          columns: ['messageId', 'chatId'],
          references: { schema: 'public', table: 'Message', columns: ['id', 'chatId'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_retryOfId_chatId_fkey',
          columns: ['retryOfId', 'chatId'],
          references: { schema: 'public', table: 'Generation', columns: ['id', 'chatId'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_sourceAssetId_chatId_fkey',
          columns: ['sourceAssetId', 'chatId'],
          references: { schema: 'public', table: 'Asset', columns: ['id', 'chatId'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_userId_periodStart_fkey',
          columns: ['userId', 'periodStart'],
          references: {
            schema: 'public',
            table: 'UsagePeriod',
            columns: ['userId', 'periodStart'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_chatId_fkey',
          columns: ['chatId'],
          references: { schema: 'public', table: 'Chat', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_photoAssetId_chatId_fkey',
          columns: ['photoAssetId', 'chatId'],
          references: { schema: 'public', table: 'Asset', columns: ['id', 'chatId'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'UsagePeriod',
        foreignKey: {
          name: 'UsagePeriod_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
