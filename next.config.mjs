/**
 * Security headers sent with every response (pages, API routes and static files).
 * The page Content-Security-Policy needs a fresh nonce per request, so it's set in proxy.ts.
 */
const securityHeaders = [
  // Browsers must use HTTPS for this site for a year. (No includeSubDomains/preload: other
  // subdomains of a custom domain might not have HTTPS yet. Ignored on plain-HTTP localhost.)
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  // Don't guess file types: a CV upload or API response is never treated as a script
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Never shown inside another site's frame (clickjacking). frame-ancestors in the CSP does
  // the same for modern browsers.
  { key: "X-Frame-Options", value: "DENY" },
  // Other sites see only "cvision.app" when users follow a link, never the page path
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The microphone is used for voice notes, on this site only; other features are off
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)" },
  // Pages opened from here (e.g. Google sign-in) can't script this window; popups still work
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  // Other sites can't embed our responses (API JSON, PDFs) as resources
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  // Don't advertise the framework in an X-Powered-By header
  poweredByHeader: false,
  // The AI skills (skills/<name>/SKILL.md) are read from disk at runtime, so the server
  // build must include them
  outputFileTracingIncludes: {
    "/*": ["./skills/**/*"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
}

export default nextConfig
