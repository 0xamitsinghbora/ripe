import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inviteCodeFrom, nextHead, normalizeInviteCode, viewFamily, type MemberRow } from "../src/family/rules";

const row = (userId: string, role: string, joined: number, patch: Partial<MemberRow> = {}): MemberRow => ({
  userId,
  role,
  displayName: userId,
  isCook: false,
  shareStatus: true,
  status: { day: "2025-03-10", mealsLogged: 1, workoutDone: false, streakDays: 1 },
  statusUpdatedAt: new Date(joined),
  joinedAt: new Date(joined),
  ...patch,
});
const family = { id: "f1", name: "Home", inviteCode: "ABCD2345" };

describe("family rules", () => {
  test("invite codes avoid look-alike characters and read back the same", () => {
    const code = inviteCodeFrom(new Uint8Array([0, 1, 2, 3, 250, 251, 254, 255]));
    assert.equal(code.length, 8);
    assert.doesNotMatch(code, /[01ILO]/);
    assert.equal(normalizeInviteCode(` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `), code);
  });

  test("the first to join leads when the head leaves", () => {
    const rows = [row("head", "head", 1), row("b", "member", 3), row("a", "member", 2)];
    assert.equal(nextHead(rows, "head"), "a");
    assert.equal(nextHead([row("head", "head", 1)], "head"), null);
  });

  test("the head sees statuses that are shared, and the invite code", () => {
    const rows = [row("m1", "member", 2), row("h", "head", 1), row("m2", "member", 3, { shareStatus: false })];
    const seen = viewFamily(family, rows, "h");
    assert.equal(seen.inviteCode, "ABCD2345");
    assert.deepEqual(seen.members.map((m) => [m.userId, Boolean(m.status)]), [["h", true], ["m1", true], ["m2", false]]);
  });

  test("a member sees only their own status and no code", () => {
    const rows = [row("h", "head", 1), row("m1", "member", 2)];
    const seen = viewFamily(family, rows, "m1");
    assert.equal(seen.inviteCode, undefined);
    assert.deepEqual(seen.members.map((m) => [m.userId, Boolean(m.status)]), [["h", false], ["m1", true]]);
  });
});
