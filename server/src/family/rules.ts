import type { Family, FamilyMember, FamilyMemberStatus } from "../../../shared/family";

/** No 0/O or 1/I/L: codes are read out loud and typed. */
const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_CODE_LENGTH = 8;

/** An invite code from random bytes (at least `INVITE_CODE_LENGTH` of them). */
export function inviteCodeFrom(bytes: Uint8Array): string {
  let code = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  return code;
}

/** What the user typed, as stored: "abcd-2345 " → "ABCD2345". */
export function normalizeInviteCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export type MemberRow = {
  userId: string;
  role: string;
  displayName: string;
  isCook: boolean;
  shareStatus: boolean;
  status: unknown;
  statusUpdatedAt: Date | null;
  joinedAt: Date;
};

/** Who leads when the head leaves: the member who joined first. Null when nobody is left. */
export function nextHead(rows: readonly MemberRow[], leavingId: string): string | null {
  const rest = rows.filter((r) => r.userId !== leavingId).sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  return rest[0]?.userId ?? null;
}

/**
 * The family as one member sees it. Statuses: your own always; the head sees
 * those of members who share. Only the head gets the invite code.
 */
export function viewFamily(
  family: { id: string; name: string; inviteCode: string },
  rows: readonly MemberRow[],
  viewerId: string,
): Family {
  const viewer = rows.find((r) => r.userId === viewerId);
  const viewerIsHead = viewer?.role === "head";
  const members: FamilyMember[] = [...rows]
    .sort((a, b) => (a.role === "head" ? -1 : b.role === "head" ? 1 : a.joinedAt.getTime() - b.joinedAt.getTime()))
    .map((r) => {
      const visible = r.userId === viewerId || (viewerIsHead && r.shareStatus);
      return {
        userId: r.userId,
        displayName: r.displayName,
        role: r.role === "head" ? "head" : "member",
        isCook: r.isCook,
        shareStatus: r.shareStatus,
        ...(visible && r.status ? { status: r.status as FamilyMemberStatus } : {}),
        ...(visible && r.statusUpdatedAt ? { statusUpdatedAt: r.statusUpdatedAt.toISOString() } : {}),
      };
    });
  return { id: family.id, name: family.name, members, ...(viewerIsHead ? { inviteCode: family.inviteCode } : {}) };
}
