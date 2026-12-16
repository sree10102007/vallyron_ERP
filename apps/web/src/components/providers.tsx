"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import { useEffect } from "react";
import { io } from "socket.io-client";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }),
  );
  useEffect(() => {
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL;
    if (!socketUrl) return;

    const socket = io(socketUrl, { withCredentials: true });
    socket.on("erp:update", (event: { module: string }) => {
      void client.invalidateQueries({ queryKey: [event.module] });
      void client.invalidateQueries({ queryKey: ["notifications"] });
      if (event.module === "invoices" || event.module === "payments" || event.module === "expenses") {
        void client.invalidateQueries({ queryKey: ["pnl"] });
        void client.invalidateQueries({ queryKey: ["dashboard"] });
      }
      if (event.module === "settings") {
        void client.invalidateQueries({ queryKey: ["features"] });
        void client.invalidateQueries({ queryKey: ["company-settings"] });
        void client.invalidateQueries({ queryKey: ["tax-rates"] });
      }
    });
    return () => {
      socket.disconnect();
    };
  }, [client]);
  return (
    <QueryClientProvider client={client}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        {children}
      </ThemeProvider>
    </QueryClientProvider>
  );
}
