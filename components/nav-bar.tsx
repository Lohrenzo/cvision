import Image from "next/image";
import Link from "next/link";
import { auth } from "@/auth";
import UserAvatar from "./auth/userAvatar";

export default async function NavBar() {
  const session = await auth();
  if (!session?.user) return null;

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-border bg-background/80 backdrop-blur-md">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link href="/home" className="flex items-center gap-3 rounded-md">
          <Image
            src="/cvision-logo.png"
            width={36}
            height={36}
            alt=""
            className="size-9 rounded-full border-0 object-cover"
          />
          <span className="leading-tight">
            <span className="block text-base font-semibold">CVision</span>
            <span className="block text-xs text-muted-foreground">
              See beyond the resumé
            </span>
          </span>
        </Link>
        <UserAvatar session={session} />
      </div>
    </nav>
  );
}
