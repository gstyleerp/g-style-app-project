import { z } from "zod";
import { ERROR_MESSAGES } from "../../config/errors";

export const authSchema = z.object({
  accessToken: z.string().trim().length(64, ERROR_MESSAGES.INVALID_ACCESS_TOKEN),
});

export type AuthFormValues = z.infer<typeof authSchema>;
