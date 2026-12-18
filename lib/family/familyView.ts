import {
  FAMILY_INVITE_CODE_LENGTH,
  familyStatusLevel,
  normalizeInviteCode,
  type Family,
  type FamilyMember,
  type FamilyStatusLevel,
} from "@/shared/family";

/** Below this share of their protein target, the head sees "Protein at N%". */
const PROTEIN_LOW_PCT = 60;

/** The signed-in person's own row, or undefined when the family isn't theirs. */
export function myMember(family: Family, userId: string | undefined): FamilyMember | undefined {
  return userId ? family.members.find((m) => m.userId === userId) : undefined;
}

export type MemberStatusLine = {
  level: FamilyStatusLevel | "private";
  text: string;
  workoutDone: boolean;
};

/**
 * One line for the head's family card. Numbers are percentages of the
 * member's own targets; nothing about weight or the body.
 */
export function memberStatusLine(member: FamilyMember, today: string): MemberStatusLine {
  if (!member.shareStatus) return { level: "private", text: "Keeps their day private", workoutDone: false };
  const status = member.status;
  const level = familyStatusLevel(status, today);
  const workoutDone = status?.day === today && status.workoutDone;
  switch (level) {
    case "stale":
      return { level, text: "No update today", workoutDone: false };
    case "not_logged":
      return { level, text: "Nothing logged yet", workoutDone };
    case "on_track":
      return { level, text: "On track", workoutDone };
    case "behind": {
      const protein = status?.proteinPct;
      const text =
        protein !== undefined && protein < PROTEIN_LOW_PCT
          ? `Protein at ${protein}%`
          : `Calories at ${status?.caloriesPct ?? 0}%`;
      return { level, text, workoutDone };
    }
  }
}

/** A typed code is ready to send once it has every character. */
export function isCompleteInviteCode(input: string): boolean {
  return normalizeInviteCode(input).length === FAMILY_INVITE_CODE_LENGTH;
}

/** "ABCD2345" → "ABCD 2345", easier to read out. */
export function formatInviteCode(code: string): string {
  const clean = normalizeInviteCode(code);
  return clean.length > 4 ? `${clean.slice(0, 4)} ${clean.slice(4)}` : clean;
}

export function familyInviteMessage(code: string): string {
  return `Join our family on Ripe with code ${formatInviteCode(code)}`;
}

/** "Head", "Cook" or both, for the member row. */
export function memberRoles(member: FamilyMember): string[] {
  return [member.role === "head" ? "Head" : null, member.isCook ? "Cook" : null].filter(
    (r): r is string => r !== null,
  );
}
