import { apiGet } from "./client";
import type { HelloData } from "./types";

export const systemApi = {
  hello: () => apiGet<HelloData>("system.hello"),
};
