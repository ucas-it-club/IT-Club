export const isSuperAdmin = (role: string) => role === "super_admin";
export const canManageAllMembers = (role: string) => role === "editor" || isSuperAdmin(role);
export const canManageEventSheets = (role: string) =>
  role === "events_editor" || isSuperAdmin(role);
export const canManageNews = (role: string) =>
  role === "media_editor" || role === "communications_editor" || isSuperAdmin(role);

export function loginEmail(identifier: string) {
  const value = identifier.trim().toLowerCase();
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    throw new Error("A valid email address is required");
  return value;
}

export function canManageMember(role: string, member: { committee?: string; isFounder?: boolean }) {
  if (canManageAllMembers(role)) return true;
  if (member.isFounder) return false;
  return role === "communications_editor"
    ? member.committee === "media" || member.committee === "relations"
    : role === "events_editor" && member.committee === "activities";
}

export function validAccessReason(reason: string) {
  const length = Array.from(reason.trim()).length;
  return length >= 10 && length <= 1000;
}
