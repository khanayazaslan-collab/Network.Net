import type { NetworkUser } from "@shared/network";
import type { StaffAccount, StaffPermission } from "@shared/site-design";
import { networkRequest } from "./network-api";

export const PERMISSION_LABELS: Record<
  StaffPermission,
  { title: string; description: string }
> = {
  "design.edit": {
    title: "Tasarımı düzenle",
    description:
      "Renk, font, ikon ve sayfa blokları için taslak hazırlayabilir.",
  },
  "design.publish": {
    title: "Tasarımı yayınla",
    description:
      "Taslağı bütün üyelere uygulayabilir ve önceki yayına dönebilir.",
  },
  "content.moderate": {
    title: "İçerik moderasyonu",
    description:
      "Gönderi bildirimlerini inceleyebilir, gönderi düzenleyebilir/kaldırabilir. Özel mesajları göremez.",
  },
  "accounts.moderate": {
    title: "Hesap moderasyonu",
    description: "Üye hesaplarını gerekçeyle dondurabilir veya banlayabilir. Yönetici ve Docka hesaplarına işlem uygulayamaz.",
  },
  "invites.manage": {
    title: "Davetleri yönet",
    description: "Kapalı ağa giriş için tek kullanımlık davet oluşturabilir.",
  },
};
export function canStaff(
  user: NetworkUser | null | undefined,
  permission: StaffPermission,
): boolean {
  return Boolean(
    user?.role === "owner" ||
    (user?.role === "admin" &&
      ["content.moderate", "accounts.moderate", "invites.manage"].includes(permission)) ||
    user?.permissions?.includes(permission),
  );
}
export function toggleStaffPermission(
  current: StaffPermission[],
  permission: StaffPermission,
  enabled: boolean,
): StaffPermission[] {
  const next = new Set(current);
  if (enabled) next.add(permission);
  else next.delete(permission);
  if (enabled && permission === "design.publish") next.add("design.edit");
  if (!enabled && permission === "design.edit") next.delete("design.publish");
  return Array.from(next);
}
export type CreateStaffInput = {
  username: string;
  displayName: string;
  password: string;
  permissions: StaffPermission[];
  badgeMediaId: number | null;
};
export const listModerators = () =>
  networkRequest<{ moderators: StaffAccount[] }>("/admin/moderators");
export const createModerator = (input: CreateStaffInput) =>
  networkRequest<{ moderator: StaffAccount }>("/admin/moderators", {
    method: "POST",
    body: JSON.stringify(input),
  });
export const updateModerator = (
  id: number,
  input: Partial<
    Pick<
      StaffAccount,
      "permissions" | "badgeMediaId" | "disabled" | "displayName"
    >
  >,
) =>
  networkRequest<{ moderator: StaffAccount }>(`/admin/moderators/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
