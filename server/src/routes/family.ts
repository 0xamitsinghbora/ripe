import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Context, Hono } from "hono";
import { z } from "zod";
import type {
  FamilyPrepResponse,
  FamilyResponse,
} from "../../../shared/api";
import { combineFamilyPrep, FAMILY_MAX_MEMBERS, FAMILY_NAME_MAX, type FamilyPrepMeal } from "../../../shared/family";
import type { RipeAuth } from "../auth/auth";
import type { Db } from "../db/client";
import { families, familyMembers } from "../db/schema";
import { inviteCodeFrom, nextHead, normalizeInviteCode, viewFamily, type MemberRow } from "../family/rules";
import { ApiError, readJson } from "../http";
import { resolveOptionalUser } from "./authAndSync";

const name = z.string().trim().min(1).max(FAMILY_NAME_MAX);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const pct = z.number().min(0).max(1000).optional();
const mealType = z.enum(["breakfast", "lunch", "dinner", "snack"]);

const CreateSchema = z.object({ name, displayName: name });
const JoinSchema = z.object({ code: z.string().min(4).max(20), displayName: name });
const UpdateSchema = z.object({
  displayName: name.optional(),
  isCook: z.boolean().optional(),
  shareStatus: z.boolean().optional(),
});
const StatusSchema = z.object({
  status: z.object({
    day,
    mealsLogged: z.number().int().min(0).max(50),
    caloriesPct: pct,
    proteinPct: pct,
    waterPct: pct,
    workoutDone: z.boolean(),
    streakDays: z.number().int().min(0).max(10_000),
  }),
});
const PrepSchema = z.object({
  meals: z
    .array(
      z.object({
        day,
        mealType,
        foods: z.array(z.object({ name: z.string().trim().min(1).max(80), grams: z.number().min(0).max(5000) })).max(20),
      }),
    )
    .max(40),
});

export type FamilyRoutesDeps = { auth: RipeAuth; db: Db };

/** Family routes (shared/family.ts). Every route needs a signed-in user. */
export function registerFamilyRoutes(app: Hono, { auth, db }: FamilyRoutesDeps) {
  const signedIn = async (c: Context) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in to use family");
    return user;
  };

  const membership = async (userId: string) =>
    (await db.select().from(familyMembers).where(eq(familyMembers.userId, userId)).limit(1)).at(0) ?? null;

  const rowsOf = async (familyId: string): Promise<MemberRow[]> =>
    db.select().from(familyMembers).where(eq(familyMembers.familyId, familyId));

  const respond = async (c: Context, userId: string) => {
    const me = await membership(userId);
    if (!me) return c.json<FamilyResponse>({ family: null });
    const family = (await db.select().from(families).where(eq(families.id, me.familyId)).limit(1)).at(0);
    if (!family) return c.json<FamilyResponse>({ family: null });
    let rows = await rowsOf(family.id);
    // The head deleted their account (their row cascaded away): the first to join leads.
    if (!rows.some((r) => r.role === "head")) {
      const heir = nextHead(rows, "");
      if (heir) {
        await db.update(familyMembers).set({ role: "head" }).where(eq(familyMembers.userId, heir));
        rows = await rowsOf(family.id);
      }
    }
    return c.json<FamilyResponse>({ family: viewFamily(family, rows, userId) });
  };

  const requireHead = async (userId: string) => {
    const me = await membership(userId);
    if (!me) throw new ApiError("not_found", "You're not in a family");
    if (me.role !== "head") throw new ApiError("forbidden", "Only the family head can do that");
    return me;
  };

  app.get("/v1/family", async (c) => {
    const user = await signedIn(c);
    return respond(c, user.id);
  });

  app.post("/v1/family", async (c) => {
    const user = await signedIn(c);
    const body = await readJson(c, CreateSchema);
    if (await membership(user.id)) throw new ApiError("bad_request", "Leave your current family first");
    const [family] = await db
      .insert(families)
      .values({ name: body.name, inviteCode: inviteCodeFrom(randomBytes(16)) })
      .returning();
    await db.insert(familyMembers).values({
      userId: user.id,
      familyId: family.id,
      role: "head",
      displayName: body.displayName,
    });
    return respond(c, user.id);
  });

  app.post("/v1/family/join", async (c) => {
    const user = await signedIn(c);
    const body = await readJson(c, JoinSchema);
    if (await membership(user.id)) throw new ApiError("bad_request", "Leave your current family first");
    const family = (
      await db.select().from(families).where(eq(families.inviteCode, normalizeInviteCode(body.code))).limit(1)
    ).at(0);
    if (!family) throw new ApiError("not_found", "That code doesn't match a family. Check it with the family head.");
    if ((await rowsOf(family.id)).length >= FAMILY_MAX_MEMBERS) {
      throw new ApiError("bad_request", `A family can have up to ${FAMILY_MAX_MEMBERS} people`);
    }
    await db.insert(familyMembers).values({
      userId: user.id,
      familyId: family.id,
      role: "member",
      displayName: body.displayName,
    });
    return respond(c, user.id);
  });

  app.patch("/v1/family/me", async (c) => {
    const user = await signedIn(c);
    const body = await readJson(c, UpdateSchema);
    if (!(await membership(user.id))) throw new ApiError("not_found", "You're not in a family");
    await db.update(familyMembers).set(body).where(eq(familyMembers.userId, user.id));
    return respond(c, user.id);
  });

  /** Leaving as head passes the role to whoever joined first; the last one out ends the family. */
  app.post("/v1/family/leave", async (c) => {
    const user = await signedIn(c);
    const me = await membership(user.id);
    if (!me) return c.json<FamilyResponse>({ family: null });
    const rows = await rowsOf(me.familyId);
    await db.delete(familyMembers).where(eq(familyMembers.userId, user.id));
    const heir = nextHead(rows, user.id);
    if (!heir) await db.delete(families).where(eq(families.id, me.familyId));
    else if (me.role === "head") {
      await db.update(familyMembers).set({ role: "head" }).where(eq(familyMembers.userId, heir));
    }
    return c.json<FamilyResponse>({ family: null });
  });

  app.delete("/v1/family/members/:userId", async (c) => {
    const user = await signedIn(c);
    const me = await requireHead(user.id);
    const target = c.req.param("userId");
    if (target === user.id) throw new ApiError("bad_request", "Use leave to leave the family");
    await db
      .delete(familyMembers)
      .where(and(eq(familyMembers.userId, target), eq(familyMembers.familyId, me.familyId)));
    return respond(c, user.id);
  });

  app.post("/v1/family/invite/rotate", async (c) => {
    const user = await signedIn(c);
    const me = await requireHead(user.id);
    await db.update(families).set({ inviteCode: inviteCodeFrom(randomBytes(16)) }).where(eq(families.id, me.familyId));
    return respond(c, user.id);
  });

  app.put("/v1/family/me/status", async (c) => {
    const user = await signedIn(c);
    const { status } = await readJson(c, StatusSchema);
    if (!(await membership(user.id))) throw new ApiError("not_found", "You're not in a family");
    await db.update(familyMembers).set({ status, statusUpdatedAt: new Date() }).where(eq(familyMembers.userId, user.id));
    return c.body(null, 204);
  });

  app.put("/v1/family/me/prep", async (c) => {
    const user = await signedIn(c);
    const { meals } = await readJson(c, PrepSchema);
    if (!(await membership(user.id))) throw new ApiError("not_found", "You're not in a family");
    await db.update(familyMembers).set({ prep: meals }).where(eq(familyMembers.userId, user.id));
    return c.body(null, 204);
  });

  /** One prep list for the day across everyone in the family. */
  app.get("/v1/family/prep", async (c) => {
    const user = await signedIn(c);
    const wanted = day.safeParse(c.req.query("day"));
    if (!wanted.success) throw new ApiError("bad_request", "day must be yyyy-MM-dd");
    const me = await membership(user.id);
    if (!me) throw new ApiError("not_found", "You're not in a family");
    const rows = await db.select().from(familyMembers).where(eq(familyMembers.familyId, me.familyId));
    const members = rows.map((r) => ({
      name: r.displayName,
      meals: Array.isArray(r.prep) ? (r.prep as FamilyPrepMeal[]) : [],
    }));
    return c.json<FamilyPrepResponse>({ day: wanted.data, meals: combineFamilyPrep(members, wanted.data) });
  });
}
