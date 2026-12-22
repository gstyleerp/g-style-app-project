import { z } from "zod";
import { apiGet, apiPost } from "./client";
import type { HelloData } from "./types";

export const systemApi = {
  hello: () => apiGet<HelloData>("system.hello"),
};

const directorySchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("success"),
    timestamp: z.string().nullable(),
    data: z.array(z.unknown()),
  }),
  z.object({ status: z.literal("error") }),
]);

const syncSchema = z.object({
  user: z.looseObject({ employee: z.string() }),
  items: z.record(z.string(), directorySchema),
});

export type SyncData = z.infer<typeof syncSchema>;
export type Timestamps = Record<string, string | null>;

export async function syncDirectories(accessToken: string, timestamps: Timestamps) {
  const data = await apiPost("syncDirectories", {
    accessToken,
    timestamps: Object.keys(timestamps).length ? timestamps : undefined,
  });
  return syncSchema.parse(data);
}
