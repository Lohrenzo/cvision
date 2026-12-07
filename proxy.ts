// proxy.ts (Next.js 16+, replaces middleware.ts and always runs on the Node.js runtime)
import { auth } from "@/auth"
import { NextResponse } from "next/server"

// Pages anyone can open without signing in
const publicPaths = ["/", "/auth/signin", "/auth/signup", "/auth/error", "/terms", "/privacy"]

/**
 * Content-Security-Policy for pages: what the browser may load and run.
 *
 * Scripts only run if they carry this request's random nonce (Next.js adds it to its own
 * scripts automatically) or are loaded by one that does ('strict-dynamic'). So even if
 * someone got HTML into a page, an injected <script> wouldn't run.
 */
function contentSecurityPolicy(nonce: string, https: boolean) {
  const isDev = process.env.NODE_ENV === "development"
  return [
    "default-src 'self'",
    // React needs eval in development only, for its error overlay
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'report-sample'${isDev ? " 'unsafe-eval'" : ""}`,
    // Inline styles: React style props and the toast library's injected <style> tag.
    // (Styles can't run code, so this is a small, accepted risk.)
    "style-src 'self' 'unsafe-inline'",
    // Profile pictures: Google accounts and the generated-avatar service
    "img-src 'self' data: blob: https://lh3.googleusercontent.com https://avatar.iran.liara.run",
    "font-src 'self' data:",
    // The browser only talks to this site's own API
    "connect-src 'self'",
    // The CV and cover letter previews are PDFs in blob: iframes; pdf.js reads uploads in a worker
    "frame-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    // Forms post here, or to Google for "Continue with Google"
    "form-action 'self' https://accounts.google.com",
    "frame-ancestors 'none'",
    // Only over HTTPS: on http://localhost it would break loading the page's own files
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ")
}

export const proxy = auth((req) => {
    const { nextUrl } = req
    const isLoggedIn = !!req.auth

    // Not signed in and asking for a protected page: send them to sign in
    if (!isLoggedIn && !publicPaths.includes(nextUrl.pathname)) {
        return NextResponse.redirect(new URL("/auth/signin", req.url))
    }

    // A fresh, unguessable nonce for every page request
    const nonce = Buffer.from(crypto.randomUUID()).toString("base64")
    const https = (req.headers.get("x-forwarded-proto") ?? nextUrl.protocol.replace(":", "")) === "https"
    const csp = contentSecurityPolicy(nonce, https)

    // Next.js reads the nonce from the request's CSP header and adds it to its scripts
    const requestHeaders = new Headers(req.headers)
    requestHeaders.set("x-nonce", nonce)
    requestHeaders.set("Content-Security-Policy", csp)

    const response = NextResponse.next({ request: { headers: requestHeaders } })
    response.headers.set("Content-Security-Policy", csp)
    return response
})

export const config = {
    // API routes check the session themselves (see app/api/*). Prefetches still go through
    // here, so the sign-in redirect applies to them too.
    matcher: [
        "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*|_next).*)",
    ],
}
