/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  // pdf-parse loads pdf.js at runtime, so keep it out of the server bundle
  serverExternalPackages: ["pdf-parse"],
}

export default nextConfig
