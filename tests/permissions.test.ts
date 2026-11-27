import { describe, expect, it } from "vitest";
import type { MemberRole } from "@/lib/db/schema";
import { can, type Capability } from "@/lib/documents/permissions";

const EXPECTED: Record<MemberRole, Capability[]> = {
  owner: ["read", "edit", "rename", "restore", "manageMembers", "delete"],
  editor: ["read", "edit", "rename", "restore"],
  viewer: ["read"],
};
const ALL: Capability[] = ["read", "edit", "rename", "restore", "manageMembers", "delete"];

describe("access policy", () => {
  for (const role of Object.keys(EXPECTED) as MemberRole[]) {
    for (const capability of ALL) {
      const allowed = EXPECTED[role].includes(capability);
      it(`${role} ${allowed ? "can" : "cannot"} ${capability}`, () => {
        expect(can(role, capability)).toBe(allowed);
      });
    }
  }

  it("grants nothing without a membership", () => {
    for (const capability of ALL) {
      expect(can(null, capability)).toBe(false);
      expect(can(undefined, capability)).toBe(false);
    }
  });
});
