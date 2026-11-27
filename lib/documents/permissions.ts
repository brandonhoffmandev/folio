import type { MemberRole } from "@/lib/db/schema";

export type Capability =
  | "read"
  | "edit"
  | "rename"
  | "restore"
  | "manageMembers"
  | "delete";

/**
 * The whole access policy in one table. Every server-side check goes through
 * `can()`, and the UI uses the same function to decide which controls to show.
 */
const GRANTS: Record<MemberRole, ReadonlySet<Capability>> = {
  owner: new Set(["read", "edit", "rename", "restore", "manageMembers", "delete"]),
  editor: new Set(["read", "edit", "rename", "restore"]),
  viewer: new Set(["read"]),
};

export function can(role: MemberRole | null | undefined, capability: Capability): boolean {
  return role ? GRANTS[role].has(capability) : false;
}

export function capabilitiesFor(role: MemberRole): Record<Capability, boolean> {
  return {
    read: can(role, "read"),
    edit: can(role, "edit"),
    rename: can(role, "rename"),
    restore: can(role, "restore"),
    manageMembers: can(role, "manageMembers"),
    delete: can(role, "delete"),
  };
}

/** Roles an owner can hand out. Ownership itself is never granted through sharing. */
export const SHAREABLE_ROLES = ["editor", "viewer"] as const satisfies readonly MemberRole[];
export type ShareableRole = (typeof SHAREABLE_ROLES)[number];

export const ROLE_LABEL: Record<MemberRole, string> = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "Can view",
};
