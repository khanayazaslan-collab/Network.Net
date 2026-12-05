import { eq } from "drizzle-orm";
import {
  networkAccounts,
  networkBootstrap,
  networkEntitlements,
} from "../../drizzle/schema";
import { getNetworkDb } from "./db";
import { hashPassword, passwordSchema } from "./security";

export const NETWORK_OWNER_USERNAME = "Docka";
export const NETWORK_OWNER_BADGE = "calligraphic-d";

function insertedId(result: unknown): number {
  const first = (result as Array<{ insertId?: number }>)[0];
  return Number(first?.insertId ?? 0);
}

/**
 * Creates the explicitly configured owner, never a visitor. The protected
 * password is read only from the runtime environment and is never returned or
 * logged. A bootstrap row serializes this with admin setup across processes.
 */
export async function seedProtectedOwner(): Promise<void> {
  const password = process.env.NETWORK_OWNER_PASSWORD;
  if (!password) return;
  if (!passwordSchema.safeParse(password).success) {
    console.error(
      "[network] protected owner seed skipped: invalid password configuration",
    );
    return;
  }
  const db = getNetworkDb();
  if (!db) return;

  const passwordHash = await hashPassword(password);
  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(networkBootstrap)
        .values({ id: 1 })
        .onDuplicateKeyUpdate({ set: { id: 1 } });
      const existingOwner = await tx
        .select({ id: networkAccounts.id })
        .from(networkAccounts)
        .where(eq(networkAccounts.role, "owner"))
        .limit(1);
      if (existingOwner.length) return;

      const inserted = await tx.insert(networkAccounts).values({
        email: null,
        username: NETWORK_OWNER_USERNAME,
        passwordHash,
        displayName: NETWORK_OWNER_USERNAME,
        badge: NETWORK_OWNER_BADGE,
        role: "owner",
        emailVerified: false,
      });
      const ownerId = insertedId(inserted);
      if (!ownerId) throw new Error("owner_seed_failed");
      await tx.insert(networkEntitlements).values({
        accountId: ownerId,
        kind: "premium",
        tier: "netrunner",
        source: "owner",
        expiresAt: null,
      });
      await tx
        .update(networkBootstrap)
        .set({ adminId: ownerId, initializedAt: new Date() })
        .where(eq(networkBootstrap.id, 1));
    });
  } catch {
    // Do not expose database details or the protected password. A later restart
    // can retry after schema/configuration repair.
    console.error("[network] protected owner seed failed");
  }
}
