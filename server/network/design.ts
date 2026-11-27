import express, { type Request, type Response, type Router } from "express";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import {
  DEFAULT_SITE_DESIGN,
  DESIGN_EXTERNAL_HOSTS,
  DESIGN_FONTS,
  DESIGN_ICONS,
  DESIGN_PAGES,
  DESIGN_SLOTS,
  type DesignState,
  type SiteBlock,
  type SiteDesign,
  type SitePalette,
  type StaffPermission,
} from "../../shared/site-design";
import {
  networkDesignState,
  networkMedia,
  networkSessions,
  type NetworkAccount,
  type NetworkDesignState,
} from "../../drizzle/schema";
import type { NetworkDb } from "./db";
import { hasStaffPermission } from "./permissions";

const PALETTE_KEYS = [
  "background",
  "surface",
  "elevated",
  "text",
  "muted",
  "border",
  "accent",
  "accentSoft",
  "navy",
  "success",
  "error",
  "warning",
] as const;
const ICON_KEYS = [
  "feed",
  "discover",
  "compose",
  "messages",
  "profile",
] as const;
const BLOCK_TYPES = ["ad", "button", "image", "spacer", "divider"] as const;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const BLOCK_ID = /^[A-Za-z0-9_-]{1,64}$/;
const ALLOWED_INTERNAL_ROUTES = new Set([
  "/",
  "/discover",
  "/compose",
  "/messages",
  "/profile",
  "/install",
  "/rooms",
]);

// Eskiden 4.5 (WCAG AA) idi; yöneticinin renk özgürlüğü için 3.0'a (büyük metin/arayüz) indirildi.
const MIN_CONTRAST = 3;

export const DESIGN_STATE_ID = 1;

export type DesignAuth = {
  account: NetworkAccount;
  session: typeof networkSessions.$inferSelect;
  rawToken: string;
};

type DesignRouteDeps = {
  authenticate: (req: Request) => Promise<DesignAuth>;
  requireDb: () => NetworkDb;
  fail: (status: number, code: string) => never;
};

export class DesignValidationError extends Error {
  constructor(public readonly reason: string) {
    super(reason);
  }
}

export class DesignConflictError extends Error {
  constructor(public readonly reason = "stale_revision") {
    super(reason);
  }
}

function invalid(reason: string): never {
  throw new DesignValidationError(reason);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function hasExactKeys(
  value: Record<string, unknown>,
  keys: readonly string[],
): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return (
    actual.length === expected.length &&
    actual.every((key, index) => key === expected[index])
  );
}

function cloneDesign<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function hexRgb(value: string): [number, number, number] {
  return [
    Number.parseInt(value.slice(1, 3), 16),
    Number.parseInt(value.slice(3, 5), 16),
    Number.parseInt(value.slice(5, 7), 16),
  ];
}

export function relativeLuminance(color: string): number {
  const [r, g, b] = hexRgb(color).map((component) => component / 255);
  const linear = (component: number) =>
    component <= 0.03928
      ? component / 12.92
      : ((component + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatio(first: string, second: string): number {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

function validatePalette(value: unknown, name: string): SitePalette {
  if (!isObject(value) || !hasExactKeys(value, PALETTE_KEYS))
    invalid(`${name}_shape`);
  const palette = value as Record<(typeof PALETTE_KEYS)[number], unknown>;
  for (const key of PALETTE_KEYS) {
    if (typeof palette[key] !== "string" || !HEX_COLOR.test(palette[key])) {
      invalid(`${name}_${key}_color`);
    }
  }
  const typed = palette as unknown as SitePalette;
  if (contrastRatio(typed.text, typed.background) < MIN_CONTRAST)
    invalid(`${name}_text_contrast`);
  if (contrastRatio(typed.muted, typed.background) < MIN_CONTRAST)
    invalid(`${name}_muted_contrast`);
  if (contrastRatio(typed.text, typed.surface) < MIN_CONTRAST)
    invalid(`${name}_surface_text_contrast`);
  if (contrastRatio(typed.muted, typed.surface) < MIN_CONTRAST)
    invalid(`${name}_surface_muted_contrast`);
  if (contrastRatio(typed.text, typed.elevated) < MIN_CONTRAST)
    invalid(`${name}_elevated_text_contrast`);
  if (contrastRatio(typed.muted, typed.elevated) < MIN_CONTRAST)
    invalid(`${name}_elevated_muted_contrast`);
  if (contrastRatio(typed.accent, typed.background) < MIN_CONTRAST)
    invalid(`${name}_button_contrast`);
  if (contrastRatio(typed.accent, typed.surface) < MIN_CONTRAST)
    invalid(`${name}_surface_button_contrast`);
  return typed;
}

export function validateDesignUrl(value: string, required = false): string {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    value.trim() !== value
  ) {
    invalid("unsafe_url");
  }
  if (!value) {
    if (required) invalid("button_url_required");
    return value;
  }
  if (/[[\]{}<>\\\u0000-\u001f\u007f]/.test(value) || /\s/.test(value)) {
    invalid("unsafe_url");
  }
  if (value.startsWith("//")) invalid("unsafe_url");
  if (value.startsWith("/")) {
    let parsed: URL;
    try {
      parsed = new URL(value, "https://network.invalid");
    } catch {
      invalid("unsafe_url");
    }
    if (
      parsed.origin !== "https://network.invalid" ||
      !ALLOWED_INTERNAL_ROUTES.has(parsed.pathname) ||
      parsed.username ||
      parsed.password
    ) {
      invalid("unsafe_url");
    }
    return value;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    invalid("unsafe_url");
  }
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password
  ) {
    invalid("unsafe_url");
  }
  if (
    !(DESIGN_EXTERNAL_HOSTS as readonly string[]).includes(
      parsed.hostname.toLowerCase(),
    ) ||
    (parsed.port && parsed.port !== "443")
  )
    invalid("unapproved_external_host");
  return value;
}

function validateBlock(value: unknown): SiteBlock {
  if (
    !isObject(value) ||
    !hasExactKeys(value, [
      "id",
      "page",
      "slot",
      "type",
      "title",
      "url",
      "mediaId",
      "icon",
      "height",
      "enabled",
    ])
  ) {
    invalid("block_shape");
  }
  const block = value as Record<string, unknown>;
  if (typeof block.id !== "string" || !BLOCK_ID.test(block.id))
    invalid("block_id");
  if (!(DESIGN_PAGES as readonly string[]).includes(String(block.page)))
    invalid("block_page");
  if (!(DESIGN_SLOTS as readonly string[]).includes(String(block.slot)))
    invalid("block_slot");
  if (!(BLOCK_TYPES as readonly string[]).includes(String(block.type)))
    invalid("block_type");
  if (typeof block.title !== "string" || block.title.length > 240)
    invalid("block_title");
  if (typeof block.url !== "string") invalid("block_url");
  validateDesignUrl(block.url, block.type === "button");
  if (
    block.mediaId !== null &&
    (typeof block.mediaId !== "number" ||
      !Number.isSafeInteger(block.mediaId) ||
      block.mediaId <= 0)
  ) {
    invalid("block_media");
  }
  if (!(DESIGN_ICONS as readonly string[]).includes(String(block.icon)))
    invalid("block_icon");
  if (
    typeof block.height !== "number" ||
    !Number.isSafeInteger(block.height) ||
    block.height < 16 ||
    block.height > 600
  ) {
    invalid("block_height");
  }
  if (typeof block.enabled !== "boolean") invalid("block_enabled");
  return block as unknown as SiteBlock;
}

export function validateSiteDesign(value: unknown): SiteDesign {
  if (
    !isObject(value) ||
    !hasExactKeys(value, [
      "version",
      "font",
      "radius",
      "light",
      "dark",
      "icons",
      "blocks",
    ])
  ) {
    invalid("design_shape");
  }
  const design = value as Record<string, unknown>;
  if (design.version !== 1) invalid("design_version");
  if (
    typeof design.font !== "string" ||
    !(DESIGN_FONTS as readonly string[]).includes(design.font)
  ) {
    invalid("design_font");
  }
  if (
    typeof design.radius !== "number" ||
    !Number.isSafeInteger(design.radius) ||
    design.radius < 0 ||
    design.radius > 24
  ) {
    invalid("design_radius");
  }
  const light = validatePalette(design.light, "light");
  const dark = validatePalette(design.dark, "dark");
  if (!isObject(design.icons) || !hasExactKeys(design.icons, ICON_KEYS))
    invalid("icons_shape");
  const icons = design.icons as Record<string, unknown>;
  for (const key of ICON_KEYS) {
    if (
      typeof icons[key] !== "string" ||
      !(DESIGN_ICONS as readonly string[]).includes(icons[key])
    ) {
      invalid(`icon_${key}`);
    }
  }
  if (!Array.isArray(design.blocks) || design.blocks.length > 40)
    invalid("blocks_limit");
  const ids = new Set<string>();
  const pages = new Set<string>();
  const blocks = design.blocks.map((block) => {
    const validated = validateBlock(block);
    if (ids.has(validated.id)) invalid("duplicate_block_id");
    ids.add(validated.id);
    pages.add(validated.page);
    return validated;
  });
  if (pages.size < 0 || pages.size > 4) invalid("pages_limit");
  return cloneDesign({
    version: 1,
    font: design.font,
    radius: design.radius,
    light,
    dark,
    icons,
    blocks,
  }) as SiteDesign;
}

export function defaultDesignState(): DesignState {
  const design = cloneDesign(DEFAULT_SITE_DESIGN);
  return {
    draft: cloneDesign(design),
    published: cloneDesign(design),
    previous: null,
    revision: 0,
    publishedAt: null,
  };
}

function asDateIso(value: Date | string | null): string | null {
  return value
    ? value instanceof Date
      ? value.toISOString()
      : new Date(value).toISOString()
    : null;
}

function decodeDesign(value: string): SiteDesign {
  try {
    return validateSiteDesign(JSON.parse(value));
  } catch (error) {
    if (error instanceof DesignValidationError) throw error;
    throw new DesignValidationError("stored_design_invalid");
  }
}

export function decodeDesignState(row: NetworkDesignState): DesignState {
  return {
    draft: decodeDesign(row.draft),
    published: decodeDesign(row.published),
    previous: row.previous ? decodeDesign(row.previous) : null,
    revision: row.revision,
    publishedAt: asDateIso(row.publishedAt),
  };
}

async function getStateRow(
  db: NetworkDb,
): Promise<NetworkDesignState | undefined> {
  const rows = await db
    .select()
    .from(networkDesignState)
    .where(eq(networkDesignState.id, DESIGN_STATE_ID))
    .limit(1);
  return rows[0];
}

export async function getDesignState(db: NetworkDb): Promise<DesignState> {
  const row = await getStateRow(db);
  return row ? decodeDesignState(row) : defaultDesignState();
}

export function updateDraftState(
  state: DesignState,
  design: unknown,
  revision: number,
): DesignState {
  if (state.revision !== revision) throw new DesignConflictError();
  const validated = validateSiteDesign(design);
  return {
    ...state,
    draft: validated,
    revision: state.revision + 1,
  };
}

export function publishDesignState(
  state: DesignState,
  revision: number,
  publishedAt = new Date().toISOString(),
): DesignState {
  if (state.revision !== revision) throw new DesignConflictError();
  return {
    ...state,
    previous: cloneDesign(state.published),
    published: cloneDesign(state.draft),
    revision: state.revision + 1,
    publishedAt,
  };
}

export function revertDesignState(
  state: DesignState,
  revision: number,
): DesignState {
  if (state.revision !== revision) throw new DesignConflictError();
  if (!state.previous) throw new DesignConflictError("no_previous_design");
  const currentPublished = cloneDesign(state.published);
  const restored = cloneDesign(state.previous);
  return {
    ...state,
    draft: cloneDesign(restored),
    published: restored,
    previous: currentPublished,
    revision: state.revision + 1,
    publishedAt: new Date().toISOString(),
  };
}

function affectedRows(result: unknown): number {
  const first = (result as Array<{ affectedRows?: number }>)[0];
  return Number(first?.affectedRows ?? 0);
}

async function persistState(
  db: NetworkDb,
  current: DesignState,
  next: DesignState,
): Promise<void> {
  const serialized = {
    draft: JSON.stringify(next.draft),
    published: JSON.stringify(next.published),
    previous: next.previous ? JSON.stringify(next.previous) : null,
    revision: next.revision,
    publishedAt: next.publishedAt ? new Date(next.publishedAt) : null,
  };
  const row = await getStateRow(db);
  if (!row) {
    try {
      await db.insert(networkDesignState).values({
        id: DESIGN_STATE_ID,
        ...serialized,
      });
      return;
    } catch {
      throw new DesignConflictError();
    }
  }
  const result = await db
    .update(networkDesignState)
    .set(serialized)
    .where(
      and(
        eq(networkDesignState.id, DESIGN_STATE_ID),
        eq(networkDesignState.revision, current.revision),
      ),
    );
  if (affectedRows(result) !== 1) throw new DesignConflictError();
}

export async function assertDesignMediaReferences(
  db: NetworkDb,
  design: SiteDesign,
  ownerId: number,
): Promise<void> {
  const mediaIds = new Set(
    design.blocks
      .map((block) => block.mediaId)
      .filter((mediaId): mediaId is number => mediaId !== null),
  );
  const state = await getDesignState(db);
  for (const mediaId of mediaIds) {
    const rows = await db
      .select()
      .from(networkMedia)
      .where(and(eq(networkMedia.id, mediaId), isNull(networkMedia.deletedAt)))
      .limit(1);
    if (!rows[0] || rows[0].purpose !== "design")
      invalid("invalid_media_reference");
    const inSharedDesign = [
      ...state.draft.blocks,
      ...state.published.blocks,
      ...(state.previous?.blocks ?? []),
    ].some((block) => block.mediaId === mediaId);
    if (rows[0].ownerId !== ownerId && !inSharedDesign)
      invalid("invalid_media_reference");
  }
}

export function designReferencesMedia(
  design: SiteDesign,
  mediaId: number,
): boolean {
  return design.blocks.some(
    (block) => block.mediaId === mediaId && block.enabled,
  );
}

export async function isDesignMediaVisible(
  db: NetworkDb,
  mediaId: number,
  account: Pick<NetworkAccount, "id" | "role" | "username" | "disabled">,
): Promise<boolean> {
  const state = await getDesignState(db);
  if (designReferencesMedia(state.published, mediaId)) return true;
  return (
    (await hasStaffPermission(db, account, "design.edit")) &&
    designReferencesMedia(state.draft, mediaId)
  );
}

async function requirePermission(
  req: Request,
  permission: StaffPermission,
  deps: DesignRouteDeps,
): Promise<{ auth: DesignAuth; db: NetworkDb }> {
  const auth = await deps.authenticate(req);
  const db = deps.requireDb();
  if (!(await hasStaffPermission(db, auth.account, permission))) {
    deps.fail(403, "permission_required");
  }
  return { auth, db };
}

function parseRevisionBody(
  value: unknown,
  deps: DesignRouteDeps,
): { revision: number; design?: unknown } {
  const result = z
    .object({
      revision: z.number().int().nonnegative(),
      design: z.unknown().optional(),
    })
    .safeParse(value);
  if (!result.success) deps.fail(400, "invalid_input");
  return result.data;
}

async function mutate(
  db: NetworkDb,
  operation: (state: DesignState, revision: number) => DesignState,
): Promise<DesignState> {
  const current = await getDesignState(db);
  const next = operation(current, current.revision);
  await persistState(db, current, next);
  return next;
}

export function registerDesignRoutes(
  router: Router,
  deps: DesignRouteDeps,
): void {
  router.get(
    "/design",
    asyncRoute(async (_req, res) => {
      const state = await getDesignState(deps.requireDb());
      res.json({ design: state.published, revision: state.revision });
    }),
  );

  router.get(
    "/admin/design",
    asyncRoute(async (req, res) => {
      const { db } = await requirePermission(req, "design.edit", deps).catch(
        async (error) => {
          if (error instanceof Error && error.message === "permission_required")
            throw error;
          throw error;
        },
      );
      // design.publish implies design.edit, so requiring edit is sufficient.
      res.json(await getDesignState(db));
    }),
  );

  router.put(
    "/admin/design",
    asyncRoute(async (req, res) => {
      const { auth, db } = await requirePermission(req, "design.edit", deps);
      const input = parseRevisionBody(req.body, deps);
      if (input.design === undefined) deps.fail(400, "invalid_design:missing_design");
      let next: DesignState;
      try {
        const current = await getDesignState(db);
        const candidate = validateSiteDesign(input.design);
        await assertDesignMediaReferences(db, candidate, auth.account.id);
        next = updateDraftState(current, candidate, input.revision);
        await persistState(db, current, next);
      } catch (error) {
        if (error instanceof DesignConflictError) deps.fail(409, error.reason);
        if (error instanceof DesignValidationError)
          deps.fail(
            400,
            error.reason === "invalid_media_reference"
              ? error.reason
              : `invalid_design:${error.reason}`,
          );
        throw error;
      }
      res.json(next);
    }),
  );

  router.post(
    "/admin/design/publish",
    asyncRoute(async (req, res) => {
      const { db } = await requirePermission(req, "design.publish", deps);
      const input = parseRevisionBody(req.body, deps);
      try {
        const current = await getDesignState(db);
        const next = publishDesignState(current, input.revision);
        await persistState(db, current, next);
        res.json(next);
      } catch (error) {
        if (error instanceof DesignConflictError) deps.fail(409, error.reason);
        throw error;
      }
    }),
  );

  router.post(
    "/admin/design/revert",
    asyncRoute(async (req, res) => {
      const { db } = await requirePermission(req, "design.publish", deps);
      const input = parseRevisionBody(req.body, deps);
      try {
        const current = await getDesignState(db);
        const next = revertDesignState(current, input.revision);
        await persistState(db, current, next);
        res.json(next);
      } catch (error) {
        if (error instanceof DesignConflictError) deps.fail(409, error.reason);
        throw error;
      }
    }),
  );
}

function asyncRoute(
  handler: (req: Request, res: Response) => Promise<void>,
): express.RequestHandler {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}
