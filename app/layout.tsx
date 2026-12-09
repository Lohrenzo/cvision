import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Sail } from "next/font/google";
import "./globals.css";
import { auth } from "@/auth";
import NavBar from "@/components/nav-bar";
import { Providers } from "./providers";
import { colorSchemeFor, parseTheme, THEME_COOKIE } from "@/lib/theme";

const sail = Sail({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-sail",
});

export const metadata: Metadata = {
  title: "CVision",
  description: "See beyond the resumé.",
};

/**
 * The user's light/dark/system choice (a cookie set on the settings page) becomes the
 * color-scheme meta tag, which globals.css maps to the page's colours. No cookie: follow
 * the device.
 */
export async function generateViewport(): Promise<Viewport> {
  const preference = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return { colorScheme: colorSchemeFor(preference) };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  return (
    <html lang="en" className={sail.variable}>
      <body className="min-h-screen antialiased">
        <Providers>
          {session?.user && <NavBar />}
          {children}
        </Providers>
      </body>
    </html>
  );
}
