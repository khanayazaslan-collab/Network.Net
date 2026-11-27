import type { NetworkAccount } from "../../drizzle/schema";
import { isActiveAccount } from "./permissions";
export function isDiscoverableAccount(
  account: Pick<
    NetworkAccount,
    "role" | "username" | "disabled" | "emailVerified"
  >,
  hasModeratorRecord: boolean,
): boolean {
  return (
    isActiveAccount(account) &&
    (account.role !== "moderator" || hasModeratorRecord)
  );
}
/* Site design is owned by the site lifecycle, not the uploader's login lifecycle.
 * This does not grant access: design purpose still needs published/draft authorization. */
export function requiresActiveMediaOwner(purpose: string): boolean {
  return purpose !== "design";
}
