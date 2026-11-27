import { describe, it, expect, vi } from "vitest";
import {
  getAccountPermissions,
  isActiveAccount,
  isOwner,
  normalizeStaffPermissions,
  ownerCapabilities,
} from "../server/network/permissions";
import {
  staffValidation,
  toStaffAccount,
  registerStaffRoutes,
} from "../server/network/staff";
import type { NetworkAccount, NetworkModerator } from "../drizzle/schema";
import type { NetworkDb } from "../server/network/db";
import express from "express";

const account = (role: NetworkAccount["role"] = "moderator") =>
  ({
    id: 9,
    role,
    username: role === "owner" ? "Docka" : "mod_9",
    displayName: "Görevli",
    email: null,
    emailVerified: false,
    disabled: false,
    createdAt: new Date("2026-11-08T00:00:00Z"),
    passwordHash: "never-return-this",
  }) as NetworkAccount;
describe("staff permission boundaries", () => {
  it("only exact Docka owner has founder privileges", () => {
    expect(isOwner(account("owner"))).toBe(true);
    expect(isOwner({ ...account("owner"), username: "other" })).toBe(false);
    expect(ownerCapabilities(account())).toEqual({
      ownerBadge: false,
      premiumUnlimited: false,
      canEditContent: false,
    });
  });
  it("staff activation is intentional; normal email verification still required", () => {
    expect(isActiveAccount(account())).toBe(true);
    expect(isActiveAccount(account("member"))).toBe(false);
    expect(isActiveAccount({ ...account(), disabled: true })).toBe(false);
  });
  it("rejects unknown permission and publish without edit", () => {
    expect(() => normalizeStaffPermissions(["owner"])).toThrow(
      "invalid_permission",
    );
    expect(() => normalizeStaffPermissions(["design.publish"])).toThrow(
      "design_publish_requires_edit",
    );
    expect(normalizeStaffPermissions(["design.edit", "design.edit"])).toEqual([
      "design.edit",
    ]);
  });
  it("does not cache mutable DB permissions in a session", async () => {
    let permissions = '["design.edit"]';
    const limit = vi.fn(async () => [{ permissions }]);
    const chain = { from: () => chain, where: () => chain, limit };
    const db = { select: () => chain } as unknown as NetworkDb;
    expect(await getAccountPermissions(db, account())).toEqual(["design.edit"]);
    permissions = '["invites.manage"]';
    expect(await getAccountPermissions(db, account())).toEqual([
      "invites.manage",
    ]);
    expect(limit).toHaveBeenCalledTimes(2);
    expect(
      await getAccountPermissions(db, { ...account(), disabled: true }),
    ).toEqual([]);
    expect(limit).toHaveBeenCalledTimes(2);
  });
  it("unknown client role/premium is rejected in create/patch payloads", () => {
    const input = {
      username: "good_mod",
      displayName: "Good Mod",
      password: "Sample-Password-2026!",
      permissions: ["design.edit"],
    };
    expect(staffValidation.moderatorCreateBody.safeParse(input).success).toBe(
      true,
    );
    expect(
      staffValidation.moderatorCreateBody.safeParse({
        ...input,
        role: "owner",
        premiumUnlimited: true,
      }).success,
    ).toBe(false);
    expect(
      staffValidation.moderatorPatchBody.safeParse({ role: "owner" }).success,
    ).toBe(false);
    expect(
      staffValidation.moderatorCreateBody.safeParse({
        ...input,
        password: "short",
      }).success,
    ).toBe(false);
  });
  it("staff DTO never returns password or founder entitlement", () => {
    const dto = toStaffAccount(account(), {
      accountId: 9,
      permissions: '["design.edit"]',
      badgeMediaId: 3,
    } as NetworkModerator);
    expect(dto.id).toBe(9);
    expect(dto.badgeMediaId).toBe(3);
    expect(dto).not.toHaveProperty("passwordHash");
    expect(dto).not.toHaveProperty("premiumUnlimited");
  });
  it("moderator cannot add more staff even with arbitrary client permissions", async () => {
    const app = express();
    app.use(express.json());
    const router = express.Router();
    const db = vi.fn(() => {
      throw Error("DB must not be reached");
    });
    registerStaffRoutes(router, {
      authenticate: async () => ({
        account: account(),
        session: {} as never,
        rawToken: "synthetic",
      }),
      requireDb: db,
      fail: (status, code) => {
        throw Object.assign(new Error(code), { status });
      },
    });
    app.use(router);
    app.use(
      (
        e: Error & { status?: number },
        _req: express.Request,
        res: express.Response,
        _next: express.NextFunction,
      ) => {
        res.status(e.status ?? 500).json({ error: e.message });
      },
    );
    const server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    try {
      const port = (server.address() as { port: number }).port;
      const r = await fetch(`http://127.0.0.1:${port}/admin/moderators`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "owner" }),
      });
      expect(r.status).toBe(403);
      expect(db).not.toHaveBeenCalled();
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((e) => (e ? reject(e) : resolve())),
      );
    }
  });
});
