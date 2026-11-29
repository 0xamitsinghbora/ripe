import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { SyncChange, SyncPullResponse } from "../../../shared/api";
import { first, one, type Db } from "../db/client";
import { records, users } from "../db/schema";

/**
 * Record sync: push local writes, pull everyone else's.
 *
 * Conflicts resolve per record by last write wins on the client clock. Every
 * stored write takes the next number from the user's own sequence while
 * holding that user's row lock, so a user's pushes serialize and "seq > cursor"
 * never skips a write that commits late.
 */
export function createSyncService(db: Db) {
  return {
    async push(userId: string, changes: SyncChange[]): Promise<number> {
      if (changes.length === 0) return 0;

      return db.transaction(async (tx) => {
        // Lock the user row: serializes this user's pushes.
        await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);

        let applied = 0;
        for (const change of dedupe(changes)) {
          const existing = first(
            await tx
              .select({ updatedAt: records.updatedAt })
              .from(records)
              .where(
                and(
                  eq(records.userId, userId),
                  eq(records.collection, change.collection),
                  eq(records.id, change.id)
                )
              )
              .limit(1)
          );

          // An older write than what we hold loses. Ties go to the newcomer so
          // a retried push is idempotent.
          if (existing && existing.updatedAt > change.updatedAt) continue;

          const { seq } = one(
            await tx
              .update(users)
              .set({ syncSeq: sql`${users.syncSeq} + 1` })
              .where(eq(users.id, userId))
              .returning({ seq: users.syncSeq })
          );

          const values = {
            data: change.deleted ? null : change.data,
            deleted: change.deleted,
            updatedAt: change.updatedAt,
            seq,
          };
          await tx
            .insert(records)
            .values({ userId, collection: change.collection, id: change.id, ...values })
            .onConflictDoUpdate({
              target: [records.userId, records.collection, records.id],
              set: values,
            });
          applied++;
        }
        return applied;
      });
    },

    async pull(userId: string, cursor: number, limit: number): Promise<SyncPullResponse> {
      const rows = await db
        .select()
        .from(records)
        .where(and(eq(records.userId, userId), gt(records.seq, cursor)))
        .orderBy(asc(records.seq))
        .limit(limit + 1);

      const page = rows.slice(0, limit);
      return {
        changes: page.map((row) => ({
          collection: row.collection,
          id: row.id,
          data: row.data,
          deleted: row.deleted,
          updatedAt: row.updatedAt,
        })),
        cursor: page.at(-1)?.seq ?? cursor,
        hasMore: rows.length > limit,
      };
    },
  };
}

export type SyncService = ReturnType<typeof createSyncService>;

/** Keeps only the newest write per record within one push. */
function dedupe(changes: SyncChange[]): SyncChange[] {
  const latest = new Map<string, SyncChange>();
  for (const change of changes) {
    const key = `${change.collection}\u0000${change.id}`;
    const current = latest.get(key);
    if (!current || change.updatedAt >= current.updatedAt) latest.set(key, change);
  }
  return [...latest.values()];
}
