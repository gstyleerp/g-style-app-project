import { useEffect, useState } from "react";
import { ERROR_MESSAGES } from "../../config/errors";
import { systemApi } from "../../services/api/endpoints";
import type { HelloData } from "../../services/api/types";

export type HelloState =
  | { status: "loading" }
  | { status: "success"; data: HelloData }
  | { status: "error"; message: string };

export function useHello(): HelloState {
  const [state, setState] = useState<HelloState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    systemApi
      .hello()
      .then((data) => {
        if (!cancelled) setState({ status: "success", data });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            status: "error",
            message: error instanceof Error ? error.message : ERROR_MESSAGES.UNKNOWN_ERROR,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
