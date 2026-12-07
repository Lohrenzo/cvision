import type { Metadata } from "next";
import { Sail } from "next/font/google";
import "./globals.css";
import { auth } from "@/auth";
import NavBar from "@/components/nav-bar";
import { Providers } from "./providers";

const sail = Sail({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-sail",
});

export const metadata: Metadata = {
  title: "CVision",
  description: "See beyond the resumé.",
};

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
