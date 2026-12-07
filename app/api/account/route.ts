import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/auth"
import { deleteUserAccount, getUserById, verifyPassword } from "@/utils/db"
import { checkFailures, recordFailure, tooManyRequests } from "@/lib/rate-limit"

const deleteSchema = z.object({
  // Required for accounts that have a password (email sign-up)
  password: z.string().max(128).optional(),
  // Required for Google-only accounts, which have no password
  confirmEmail: z.string().max(320).optional(),
})

/**
 * Delete the signed-in user's account
 *
 * DELETE /api/account
 * Body (JSON): { password } for email accounts, { confirmEmail } for Google-only accounts
 *
 * Authentication: a valid session is required (401 otherwise).
 * Authorization: the account deleted is always the session's own user. The id is never
 * taken from the request, and the user must prove it's them again: their current
 * password, or for Google-only accounts their email address typed out (403 otherwise).
 *
 * Deleting the user also deletes their linked Google accounts and sessions (cascade).
 */
export async function DELETE(request: NextRequest) {
  // A JSON body means a cross-site page can't send this request without a CORS preflight,
  // which this route doesn't allow
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 415 })
  }
  // Belt and braces against cross-site requests: when the browser says where the request
  // came from, it must be this site
  const origin = request.headers.get("origin")
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const session = await auth()
  const userId = session?.user?.id
  if (!userId) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 })
  }

  const parsed = deleteSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
  const { password, confirmEmail } = parsed.data

  // 5 wrong passwords in 15 minutes locks this check (shared with password changes),
  // so someone with access to a signed-in browser can't guess their way in
  const lockout = await checkFailures("passwordCheck", userId)
  if (!lockout.ok) return tooManyRequests(lockout)

  try {
    const user = await getUserById(userId)
    if (!user) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 })
    }

    if (user.password) {
      if (!password || !(await verifyPassword(password, user.password))) {
        await recordFailure("passwordCheck", userId)
        return NextResponse.json({ error: "Incorrect password" }, { status: 403 })
      }
    } else if (confirmEmail?.trim().toLowerCase() !== user.email.toLowerCase()) {
      return NextResponse.json({ error: "The email address doesn't match your account" }, { status: 403 })
    }

    await deleteUserAccount(user.id, user.email)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("Delete account error:", error)
    return NextResponse.json({ error: "Couldn't delete your account. Please try again." }, { status: 500 })
  }
}
