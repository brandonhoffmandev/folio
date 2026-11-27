import { z } from "zod";
import { SHAREABLE_ROLES } from "@/lib/documents/permissions";
import { AppError } from "@/lib/errors";
import { TITLE_MAX } from "@/lib/limits";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Enter an email address.")
  .pipe(z.email("That doesn't look like an email address."))
  .transform(normalizeEmail);

export const titleSchema = z
  .string()
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(1, "Give the document a title.")
      .max(TITLE_MAX, `Titles can be at most ${TITLE_MAX} characters.`),
  );

export const idSchema = z.uuid();
export const revisionSchema = z.number().int().positive();
export const shareRoleSchema = z.enum(SHAREABLE_ROLES);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

/** Parse or throw an AppError carrying the first human-readable issue. */
export function parseInput<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new AppError("invalid", parsed.error.issues[0]?.message ?? "Some of the input is invalid.");
  }
  return parsed.data;
}

/** Unknown or malformed ids are treated exactly like documents you can't see. */
export function isUuid(value: unknown): value is string {
  return idSchema.safeParse(value).success;
}
