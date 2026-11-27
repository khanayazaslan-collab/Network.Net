import express, { type Request, type Response, type Router } from "express";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import {
  networkAccounts,
  networkMedia,
  networkModerators,
  networkSessions,
  type NetworkAccount,
  type NetworkModerator,
} from "../../drizzle/schema";
import {
  STAFF_PERMISSIONS,
  type StaffPermission,
  type StaffAccount,
} from "../../shared/site-design";
import type { NetworkDb } from "./db";
import {
  displayNameSchema,
  hashPassword,
  idSchema,
  passwordSchema,
} from "./security";
import {
  isOwner,
  normalizeStaffPermissions,
  normalizeUsername,
  USERNAME_PATTERN,
  parseStoredPermissions,
} from "./permissions";

export type StaffAuth = {
  account: NetworkAccount;
  session: typeof networkSessions.$inferSelect;
  rawToken: string;
};

type StaffRouteDeps = {
  authenticate: (req: Request) => Promise<StaffAuth>;
  requireDb: () => NetworkDb;
  fail: (status: number, code: string) => never;
};

const permissionEnum = z.enum([...STAFF_PERMISSIONS]);
const moderatorCreateBody = z
  .object({
    username: z.string().trim().regex(USERNAME_PATTERN),
    displayName: displayNameSchema,
    password: passwordSchema,
    permissions: z.array(permissionEnum).max(STAFF_PERMISSIONS.length),
    badgeMediaId: idSchema.nullable().optional(),
  })
  .strict();
const moderatorPatchBody = z
  .object({
    permissions: z
      .array(permissionEnum)
      .max(STAFF_PERMISSIONS.length)
      .optional(),
    badgeMediaId: idSchema.nullable().optional(),
    disabled: z.boolean().optional(),
    displayName: displayNameSchema.optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "at_least_one_field_required",
  );

function asyncRoute(
  handler: (req: Request, res: Response) => Promise<void>,
): express.RequestHandler {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}

function parseBody<T>(
  schema: z.ZodType<T>,
  value: unknown,
  fail: StaffRouteDeps["fail"],
): T {
  const result = schema.safeParse(value);
  if (!result.success)
    fail(400, result.error.issues[0]?.message ?? "invalid_input");
  return result.data;
}

function insertedId(result: unknown): number {
  const first = (result as Array<{ insertId?: number }>)[0];
  return Number(first?.insertId ?? 0);
}

function affectedRows(result: unknown): number {
  const first = (result as Array<{ affectedRows?: number }>)[0];
  return Number(first?.affectedRows ?? 0);
}

function asIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function isDuplicateError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: string }).code === "ER_DUP_ENTRY",
  );
}

function normalizeAndValidatePermissions(
  input: readonly string[],
  fail: StaffRouteDeps["fail"],
): StaffPermission[] {
  try {
    return normalizeStaffPermissions(input);
  } catch (error) {
    fail(400, error instanceof Error ? error.message : "invalid_permission");
  }
}

async function findAccount(
  db: NetworkDb,
  accountId: number,
): Promise<NetworkAccount | undefined> {
  const rows = await db
    .select()
    .from(networkAccounts)
    .where(eq(networkAccounts.id, accountId))
    .limit(1);
  return rows[0];
}

async function findModerator(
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

async function assertBadgeMedia(
  db: NetworkDb,
  ownerId: number,
  badgeMediaId: number | null | undefined,
  fail: StaffRouteDeps["fail"],
): Promise<void> {
  if (badgeMediaId === undefined || badgeMediaId === null) return;
  const rows = await db
    .select()
    .from(networkMedia)
    .where(
      and(
        eq(networkMedia.id, badgeMediaId),
        eq(networkMedia.ownerId, ownerId),
        isNull(networkMedia.deletedAt),
      ),
    )
    .limit(1);
  if (!rows[0] || rows[0].purpose !== "badge") fail(400, "invalid_media");
}

export function toStaffAccount(
  account: NetworkAccount,
  moderator: NetworkModerator,
): StaffAccount {
  return {
    id: account.id,
    username: account.username ?? "",
    displayName: account.displayName,
    permissions: parseStoredPermissions(moderator.permissions),
    badgeMediaId: moderator.badgeMediaId ?? null,
    disabled: account.disabled,
    createdAt: asIso(account.createdAt),
  };
}

async function listStaffAccounts(db: NetworkDb): Promise<StaffAccount[]> {
  const rows = await db.select().from(networkModerators);
  const result: StaffAccount[] = [];
  for (const moderator of rows) {
    const account = await findAccount(db, moderator.accountId);
    if (account?.role === "moderator")
      result.push(toStaffAccount(account, moderator));
  }
  return result;
}

async function assertOwner(
  auth: StaffAuth,
  fail: StaffRouteDeps["fail"],
): Promise<void> {
  if (!isOwner(auth.account)) fail(403, "owner_required");
}

async function createModerator(
  db: NetworkDb,
  auth: StaffAuth,
  input: z.infer<typeof moderatorCreateBody>,
  deps: StaffRouteDeps,
): Promise<StaffAccount> {
  const username = normalizeUsername(input.username);
  const normalizedUsername = normalizeUsername(username);
  if (normalizedUsername === "docka") deps.fail(409, "username_unavailable");

  // Do the comparison in application code as well as relying on the unique
  // index: MySQL collations differ between existing deployments.
  const existingAccounts = await db
    .select({ id: networkAccounts.id, username: networkAccounts.username })
    .from(networkAccounts);
  if (
    existingAccounts.some(
      (account) =>
        account.username &&
        normalizeUsername(account.username) === normalizedUsername,
    )
  ) {
    deps.fail(409, "username_unavailable");
  }

  const permissions = normalizeAndValidatePermissions(
    input.permissions,
    deps.fail,
  );
  await assertBadgeMedia(db, auth.account.id, input.badgeMediaId, deps.fail);
  const passwordHash = await hashPassword(input.password);

  try {
    let accountId = 0;
    await db.transaction(async (tx) => {
      const inserted = await tx.insert(networkAccounts).values({
        email: null,
        username,
        passwordHash,
        displayName: input.displayName,
        badge: "",
        role: "moderator",
        emailVerified: false,
        disabled: false,
      });
      accountId = insertedId(inserted);
      if (!accountId) deps.fail(500, "account_creation_failed");
      await tx.insert(networkModerators).values({
        accountId,
        permissions: JSON.stringify(permissions),
        badgeMediaId: input.badgeMediaId ?? null,
      });
    });
    const account = await findAccount(db, accountId);
    const moderator = await findModerator(db, accountId);
    if (!account || !moderator) deps.fail(500, "account_creation_failed");
    return toStaffAccount(account, moderator);
  } catch (error) {
    if (error instanceof Error && error.message === "account_creation_failed")
      throw error;
    if (isDuplicateError(error)) deps.fail(409, "username_unavailable");
    throw error;
  }
}

async function updateModerator(
  db: NetworkDb,
  auth: StaffAuth,
  accountId: number,
  input: z.infer<typeof moderatorPatchBody>,
  deps: StaffRouteDeps,
): Promise<StaffAccount> {
  const account = await findAccount(db, accountId);
  const moderator = await findModerator(db, accountId);
  if (!account || account.role !== "moderator" || !moderator)
    deps.fail(404, "moderator_not_found");
  const permissions =
    input.permissions === undefined
      ? undefined
      : normalizeAndValidatePermissions(input.permissions, deps.fail);
  await assertBadgeMedia(db, auth.account.id, input.badgeMediaId, deps.fail);
  await db.transaction(async (tx) => {
    const staffPatch: Partial<typeof networkModerators.$inferInsert> = {};
    if (permissions !== undefined)
      staffPatch.permissions = JSON.stringify(permissions);
    if (input.badgeMediaId !== undefined)
      staffPatch.badgeMediaId = input.badgeMediaId;
    if (Object.keys(staffPatch).length)
      await tx
        .update(networkModerators)
        .set(staffPatch)
        .where(eq(networkModerators.accountId, accountId));
    const accountPatch: Partial<typeof networkAccounts.$inferInsert> = {};
    if (input.displayName !== undefined)
      accountPatch.displayName = input.displayName;
    if (input.disabled !== undefined) accountPatch.disabled = input.disabled;
    if (Object.keys(accountPatch).length)
      await tx
        .update(networkAccounts)
        .set(accountPatch)
        .where(eq(networkAccounts.id, accountId));
    if (input.disabled)
      await tx
        .update(networkSessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(networkSessions.accountId, accountId),
            isNull(networkSessions.revokedAt),
          ),
        );
  });
  const updatedAccount = await findAccount(db, accountId);
  const updatedModerator = await findModerator(db, accountId);
  if (!updatedAccount || !updatedModerator)
    deps.fail(500, "moderator_update_failed");
  return toStaffAccount(updatedAccount, updatedModerator);
}

export function registerStaffRoutes(
  router: Router,
  deps: StaffRouteDeps,
): void {
  router.get(
    "/admin/moderators",
    asyncRoute(async (req, res) => {
      const auth = await deps.authenticate(req);
      await assertOwner(auth, deps.fail);
      res.json({ moderators: await listStaffAccounts(deps.requireDb()) });
    }),
  );

  router.post(
    "/admin/moderators",
    asyncRoute(async (req, res) => {
      const auth = await deps.authenticate(req);
      await assertOwner(auth, deps.fail);
      const input = parseBody(moderatorCreateBody, req.body, deps.fail);
      const moderator = await createModerator(
        deps.requireDb(),
        auth,
        input,
        deps,
      );
      res.status(201).json({ moderator });
    }),
  );

  router.patch(
    "/admin/moderators/:id",
    asyncRoute(async (req, res) => {
      const auth = await deps.authenticate(req);
      await assertOwner(auth, deps.fail);
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) deps.fail(400, "invalid_id");
      const input = parseBody(moderatorPatchBody, req.body, deps.fail);
      const moderator = await updateModerator(
        deps.requireDb(),
        auth,
        id,
        input,
        deps,
      );
      res.json({ moderator });
    }),
  );
}

export const staffValidation = {
  moderatorCreateBody,
  moderatorPatchBody,
};
