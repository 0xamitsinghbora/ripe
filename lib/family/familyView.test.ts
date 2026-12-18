import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Family, FamilyMember, FamilyMemberStatus } from "@/shared/family";
import {
  familyInviteMessage,
  formatInviteCode,
  isCompleteInviteCode,
  memberRoles,
  memberStatusLine,
  myMember,
} from "./familyView";

const TODAY = "2027-01-15";

const status = (over: Partial<FamilyMemberStatus> = {}): FamilyMemberStatus => ({
  day: TODAY,
  mealsLogged: 2,
  caloriesPct: 80,
  proteinPct: 75,
  workoutDone: false,
  streakDays: 3,
  ...over,
});

const member = (over: Partial<FamilyMember> = {}): FamilyMember => ({
  userId: "u1",
  displayName: "Asha",
  role: "member",
  isCook: false,
  shareStatus: true,
  status: status(),
  ...over,
});

describe("myMember", () => {
  const family: Family = { id: "f", name: "Home", members: [member(), member({ userId: "u2" })] };

  it("finds the signed-in person", () => {
    assert.equal(myMember(family, "u2")?.userId, "u2");
  });

  it("is undefined when signed out or not listed", () => {
    assert.equal(myMember(family, undefined), undefined);
    assert.equal(myMember(family, "u9"), undefined);
  });
});

describe("memberStatusLine", () => {
  it("says on track with the workout", () => {
    assert.deepEqual(memberStatusLine(member({ status: status({ workoutDone: true }) }), TODAY), {
      level: "on_track",
      text: "On track",
      workoutDone: true,
    });
  });

  it("names low protein as a number", () => {
    assert.equal(memberStatusLine(member({ status: status({ proteinPct: 45 }) }), TODAY).text, "Protein at 45%");
  });

  it("names high calories as a number", () => {
    assert.equal(memberStatusLine(member({ status: status({ caloriesPct: 130 }) }), TODAY).text, "Calories at 130%");
  });

  it("nothing logged yet today", () => {
    assert.equal(memberStatusLine(member({ status: status({ mealsLogged: 0 }) }), TODAY).level, "not_logged");
  });

  it("an old or missing status is no update, and hides the workout", () => {
    const old = memberStatusLine(member({ status: status({ day: "2027-01-14", workoutDone: true }) }), TODAY);
    assert.deepEqual(old, { level: "stale", text: "No update today", workoutDone: false });
    assert.equal(memberStatusLine(member({ status: undefined }), TODAY).level, "stale");
  });

  it("respects a member who doesn't share", () => {
    assert.equal(memberStatusLine(member({ shareStatus: false }), TODAY).level, "private");
  });
});

describe("invite codes", () => {
  it("is complete at 8 characters, ignoring spaces and dashes", () => {
    assert.equal(isCompleteInviteCode("abcd-2345"), true);
    assert.equal(isCompleteInviteCode("ABCD234"), false);
    assert.equal(isCompleteInviteCode(""), false);
  });

  it("formats in two groups", () => {
    assert.equal(formatInviteCode("abcd2345"), "ABCD 2345");
    assert.equal(formatInviteCode("AB"), "AB");
  });

  it("writes the share message", () => {
    assert.equal(familyInviteMessage("ABCD2345"), "Join our family on Ripe with code ABCD 2345");
  });
});

describe("memberRoles", () => {
  it("lists head and cook", () => {
    assert.deepEqual(memberRoles(member({ role: "head", isCook: true })), ["Head", "Cook"]);
    assert.deepEqual(memberRoles(member()), []);
  });
});
