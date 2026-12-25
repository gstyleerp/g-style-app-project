import { authFields } from "../../config/fields";
import { z } from "zod";
import { ERROR_MESSAGES } from "../../config/errors";

export const authSchema = z.object({
  accessToken: z
    .string()
    .trim()
    .refine(
      (value): boolean => value.length === 64 || (!authFields.accessToken.required && !value),
      ERROR_MESSAGES.INVALID_ACCESS_TOKEN,
    ),
});

export type AuthFormValues = z.infer<typeof authSchema>;
