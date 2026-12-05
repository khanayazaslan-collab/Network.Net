import { and, eq, gt, isNull, or } from "drizzle-orm";
import {
  networkEntitlements,
  networkModerators,
  type NetworkAccount,
  type NetworkModerator,
} from "../../drizzle/schema";
import {
  STAFF_PERMISSIONS,
  type StaffPermission,
} from "../../shared/site-design";
import type { NetworkDb } from "./db";
import type { PremiumTier } from "../../shared/premium";

export const ALL_STAFF_PERMISSIONS: StaffPermission[] = [...STAFF_PERMISSIONS];

export function isOwner(
  account: Pick<NetworkAccount, "role" | "username">,
): boolean {
  return (
    account.role === "owner" && account.username?.toLowerCase() === "docka"
  );
}

export function isActiveAccount(
  account: Pick<
    NetworkAccount,
    "role" | "username" | "disabled" | "emailVerified"
  >,
): boolean {
  if (account.disabled) return false;
  // Owner and owner-created moderators are intentionally SMTP-independent.
  return Boolean(
    account.emailVerified || isOwner(account) || account.role === "moderator",
  );
}

export function isAdministrator(
  account: Pick<NetworkAccount, "role" | "username">,
): boolean {
  return account.role === "admin" || isOwner(account);
}

export function ownerCapabilities(
  account: Pick<NetworkAccount, "role" | "username">,
) {
  const owner = isOwner(account);
  return { ownerBadge: owner, premiumUnlimited: owner, canEditContent: owner };
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,32}$/;

export function isValidStaffUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username.trim());
}

export type LoginIdentifierKind =
  | "owner-username"
  | "moderator-username"
  | "email";

export function classifyLoginIdentifier(
  identifier: string,
): LoginIdentifierKind {
  const normalized = identifier.trim().toLowerCase();
  if (normalized === "docka") return "owner-username";
  return isValidStaffUsername(identifier) ? "moderator-username" : "email";
}

export function parseStoredPermissions(
  value: string | null | undefined,
): StaffPermission[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const unique: StaffPermission[] = [];
    for (const item of parsed) {
      if (
        typeof item === "string" &&
        (STAFF_PERMISSIONS as readonly string[]).includes(item) &&
        !unique.includes(item as StaffPermission)
      ) {
        unique.push(item as StaffPermission);
      }
    }
    return unique;
  } catch {
    return [];
  }
}

export function normalizeStaffPermissions(
  permissions: readonly string[],
): StaffPermission[] {
  const unique: StaffPermission[] = [];
  for (const permission of permissions) {
    if (!(STAFF_PERMISSIONS as readonly string[]).includes(permission)) {
      throw new Error("invalid_permission");
    }
    const normalized = permission as StaffPermission;
    if (!unique.includes(normalized)) unique.push(normalized);
  }
  if (unique.includes("design.publish") && !unique.includes("design.edit")) {
    throw new Error("design_publish_requires_edit");
  }
  return unique;
}

export async function getModeratorRecord(
  db: NetworkDb,
  accountId: number,
): Promise<NetworkModerator | undefined> {
  const rows = await db
    .select()
    .from(networkModerators)
    .where(eq(networkModerators.accountId, accountId))
    .limit(1);
  return rows[0];
}

/**
 * Resolve permissions from the current database row on every request. Tokens
 * never carry an authorization decision and cached NetworkUser JSON is not
 * consulted for authorization.
 */
export async function getAccountPermissions(
  db: NetworkDb,
  account: Pick<NetworkAccount, "id" | "role" | "username" | "disabled">,
): Promise<StaffPermission[]> {
  if (account.disabled) return [];
  if (isOwner(account)) return [...ALL_STAFF_PERMISSIONS];
  if (account.role === "admin") {
    return ["content.moderate", "accounts.moderate", "invites.manage"];
  }
  if (account.role !== "moderator") return [];
  const moderator = await getModeratorRecord(db, account.id);
  return parseStoredPermissions(moderator?.permissions);
}

export async function hasStaffPermission(
  db: NetworkDb,
  account: Pick<NetworkAccount, "id" | "role" | "username" | "disabled">,
  permission: StaffPermission,
): Promise<boolean> {
  const permissions = await getAccountPermissions(db, account);
  return permissions.includes(permission);
}

/** Legacy admin access remains available for existing moderation/invite areas. */
export async function canModerateContent(
  db: NetworkDb,
  account: Pick<NetworkAccount, "id" | "role" | "username" | "disabled">,
): Promise<boolean> {
  return (
    isOwner(account) ||
    account.role === "admin" ||
    (await hasStaffPermission(db, account, "content.moderate"))
  );
}

/** Legacy admins retain invite management; ordinary moderators need the exact permission. */
export async function canManageInvites(
  db: NetworkDb,
  account: Pick<NetworkAccount, "id" | "role" | "username" | "disabled">,
): Promise<boolean> {
  return (
    isOwner(account) ||
    account.role === "admin" ||
    (await hasStaffPermission(db, account, "invites.manage"))
  );
}

export function canUseDirectStaffLogin(
  account: Pick<NetworkAccount, "role" | "username" | "disabled">,
  identifier: string,
): boolean {
  return Boolean(
    !account.disabled &&
    account.role === "moderator" &&
    account.username &&
    normalizeUsername(account.username) === normalizeUsername(identifier),
  );
}

/**
 * Hareketli profil görselleri: yönetici, moderatör, sahip veya aktif premium.
 */
export async function canUseAnimatedProfileMedia(
  db: NetworkDb,
  account: Pick<NetworkAccount, "id" | "role" | "username">,
): Promise<boolean> {
  if (isAdministrator(account) || account.role === "moderator") return true;
  return (await getPremiumTier(db, account)) !== null;
}

export async function getPremiumTier(
  db: NetworkDb,
  account: Pick<NetworkAccount, "id" | "role" | "username">,
): Promise<PremiumTier | null> {
  if (isOwner(account)) return "netrunner";
  const rows = await db
    .select({ tier: networkEntitlements.tier })
    .from(networkEntitlements)
    .where(
      and(
        eq(networkEntitlements.accountId, account.id),
        eq(networkEntitlements.kind, "premium"),
        or(
          isNull(networkEntitlements.expiresAt),
          gt(networkEntitlements.expiresAt, new Date()),
        ),
      ),
    )
    .limit(1);
  return (rows[0]?.tier as PremiumTier | undefined) ?? null;
}
