import { z } from "zod";

export const authSchema = z.object({
  accessToken: z.string().trim().length(64, "Ключ должен содержать 64 символа"),
});

export type AuthFormValues = z.infer<typeof authSchema>;
