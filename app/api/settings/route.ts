import { type NextRequest, NextResponse } from "next/server"
import { checkFailures, clearFailures, recordFailure, tooManyRequests } from "@/lib/rate-limit"
import { auth } from "@/auth"
import { passwordChangeSchema } from "@/lib/zod"
import { getUserById, getUserProfileById, resetPassword } from "@/utils/db"

/**
 * Account Settings Data API Route
 *
 * Retrieves user profile for display
 *
 * @param request - Next.js request object with auth cookie
 *
 * @returns User profile data or error message
 */
export async function GET(request: NextRequest) {
  try {
    // Verify user authentication
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 })
    }

    // Get user profile data
    const user = await getUserProfileById(session?.user.id as string)
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }
    // Google-only accounts have no password: the page uses this to choose
    // what to ask for when changing the password or deleting the account
    const hasPassword = !!(await getUserById(user.id))?.password

    // Get user's CV analysis history
    // const analyses = await getUserAnalyses(session.userId, 10) // Get last 10 analyses

    // Return dashboard data
    return NextResponse.json({ ...user, hasPassword })
    // analyses: analyses.map((analysis) => ({
    //   id: analysis.id,
    //   job_role: analysis.job_role,
    //   overall_score: analysis.overall_score,
    //   match_percentage: analysis.match_percentage,
    //   created_at: analysis.created_at,
    //   analysis_results: analysis.analysis_results,
    // })),
  } catch (error) {
    // console.error("Dashboard data error:", error)
    return NextResponse.json({ error: "Failed to load dashboard data" }, { status: 500 })
  }
}

/**
 * Update user password API route
 *
 *
 * @param request - Next.js request object
 *
 * @returns Updated user profile or error message
 */
export async function PUT(request: NextRequest) {
  try {
    // Verify user authentication
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 })
    }

    const userId = session.user.id as string
    // Wrong current passwords count towards a lockout (shared with account deletion)
    const lockout = await checkFailures("passwordCheck", userId)
    if (!lockout.ok) return tooManyRequests(lockout)

    // The new password must meet the same rules as at sign-up (the form checks too, but
    // requests can be sent without the form)
    const parsed = passwordChangeSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      const message = parsed.error.issues.find((issue) => issue.path[0] === "newPassword")?.message
      return NextResponse.json({ error: message ?? "Invalid password format" }, { status: 400 })
    }
    const { currentPassword, newPassword } = parsed.data

    // Update user password in database
    let updatedUser
    try {
      updatedUser = await resetPassword(userId, currentPassword, newPassword)
    } catch (error) {
      if (error instanceof Error && error.message === "Current password is incorrect") {
        await recordFailure("passwordCheck", userId)
        return NextResponse.json({ error: "Your current password is incorrect" }, { status: 403 })
      }
      throw error
    }
    await clearFailures("passwordCheck", userId)

    // Return updated profile
    return NextResponse.json(updatedUser)
  } catch (error) {
    // console.error("Update profile error:", error)
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 })
  }
}