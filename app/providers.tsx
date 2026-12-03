"use client";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DATA_SYNCED_EVENT } from "./lib/offline";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60_000, gcTime: 24 * 60 * 60_000, refetchOnWindowFocus: true, retry: 1 },
        },
      })
  );

  // When offline changes reach the server, refresh everything on screen.
  useEffect(() => {
    const refresh = () => client.invalidateQueries();
    window.addEventListener(DATA_SYNCED_EVENT, refresh);
    return () => window.removeEventListener(DATA_SYNCED_EVENT, refresh);
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
