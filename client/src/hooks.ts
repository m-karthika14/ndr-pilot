/**
 * @file Loads data and keeps it fresh when the server says something changed.
 *
 * Connected to: used by `Dashboard`, `ConversationDetails` and `CustomerChat`; uses `api`.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { token } from "./api";

/** Runs `load` now, whenever `key` changes, and on every live update. */
export function useLive<T>(load: () => Promise<T>, key: string, credentials?: { chatToken: string }) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const latest = useRef(load);
  latest.current = load;

  const refresh = useCallback(async () => {
    try {
      setData(await latest.current());
      setError("");
    } catch (failure) {
      setError((failure as Error).message);
    }
  }, []);

  useEffect(() => void refresh(), [key, refresh]);

  useEffect(() => {
    let pending: number | undefined;
    const socket = io({ auth: credentials ?? { token: token.get() } });
    // Many changes can arrive together (outreach), so reload at most once a second.
    socket.on("conversation:updated", () => {
      pending ??= window.setTimeout(() => {
        pending = undefined;
        void refresh();
      }, 1000);
    });
    return () => {
      window.clearTimeout(pending);
      socket.close();
    };
  }, [refresh, credentials?.chatToken]);

  return { data, error, refresh };
}
