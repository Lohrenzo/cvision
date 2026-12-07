// proxy.ts (Next.js 16+, replaces middleware.ts and always runs on the Node.js runtime)
import { auth } from "@/auth"
import { NextResponse } from "next/server"

// Pages anyone can open without signing in
const publicPaths = ["/", "/auth/signin", "/auth/signup", "/auth/error", "/terms", "/privacy"]

export const proxy = auth((req) => {
    const { nextUrl } = req
    const isLoggedIn = !!req.auth

    // Not signed in and asking for a protected page: send them to sign in
    if (!isLoggedIn && !publicPaths.includes(nextUrl.pathname)) {
        return NextResponse.redirect(new URL("/auth/signin", req.url))
    }

    return NextResponse.next()
})

export const config = {
    // API routes check the session themselves (see app/api/*)
    matcher: [
        "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*|_next).*)",
    ],
}
