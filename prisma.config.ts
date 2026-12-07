import "dotenv/config"
import { defineConfig } from "prisma/config"

/**
 * Prisma CLI configuration (Prisma 7+).
 *
 * The CLI no longer reads .env on its own, so dotenv loads it here.
 * Migrations use the direct (non-pooled) Neon URL, because migrate does not work
 * through PgBouncer. process.env is used instead of env() so that
 * `prisma generate` (run on postinstall) still works when no URL is set.
 */
export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: {
        path: "prisma/migrations",
    },
    datasource: {
        url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
    },
})
