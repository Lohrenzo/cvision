"use client";

import { useEffect } from "react";
import { SessionProvider } from "next-auth/react";
import { Toaster } from "react-hot-toast";
import { listenForThemeChanges } from "@/lib/theme";

export function Providers({ children }: { children: React.ReactNode }) {
  // A theme change in another tab applies here too
  useEffect(() => listenForThemeChanges(), []);

  return (
    <SessionProvider>
      {children}
      <Toaster
        position="bottom-right"
        reverseOrder={false}
        gutter={8}
        toastOptions={{
          className: "",
          duration: 5000,
          removeDelay: 1000,
          style: {
            background: "var(--card)",
            color: "var(--card-foreground)",
            border: "1px solid var(--border)",
            fontSize: "0.875rem",
          },
          success: {
            duration: 3000,
            iconTheme: {
              primary: "var(--brand)",
              secondary: "var(--brand-foreground)",
            },
          },
        }}
      />
    </SessionProvider>
  );
}
