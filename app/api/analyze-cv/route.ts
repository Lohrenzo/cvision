import { NoOutputGeneratedError } from "ai"
import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/auth"
import { analyzeCV } from "@/lib/cv/analyze"
import { consume, tooManyRequests } from "@/lib/rate-limit"

export type { CVAnalysisResult } from "@/lib/cv/analyze"

// Same limits as the rewrite route: a long CV is ~15,000 characters, so these only stop abuse
const requestSchema = z.object({
  jobRole: z.string().trim().min(1).max(200),
  jobDescription: z.string().trim().max(30_000).optional(),
  cvText: z.string().trim().min(1).max(60_000),
})

/**
 * CV Analysis API Route
 *
 * Analyses a CV against a job role (and description, if given).
 *
 * Body (JSON): { jobRole: string, jobDescription?: string, cvText: string }
 * Returns the analysis, plus the job keywords it was scored against (`jobKeywords`),
 * which the rewrite uses so before/after scores are measured the same way.
 */
export async function POST(request: NextRequest) {
  // Require an authenticated session
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 })
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    const tooLong = parsed.error.issues.some((issue) => issue.code === "too_big")
    return NextResponse.json(
      { error: tooLong ? "Your CV or job description is too long. Please shorten it and try again." : "Job role and CV text are required" },
      { status: tooLong ? 413 : 400 },
    )
  }
  const { jobRole, jobDescription, cvText } = parsed.data

  const limit = await consume("analyze", session.user.id ?? session.user.email ?? "")
  if (!limit.ok) return tooManyRequests(limit)

  try {
    const analysis = await analyzeCV({ cvText, jobRole, jobDescription: jobDescription || undefined })
    return NextResponse.json(analysis)
  } catch (error) {
    await limit.refund()
    // The model didn't return a result matching the schema
    if (NoOutputGeneratedError.isInstance(error)) {
      return NextResponse.json({ error: "Invalid response format from AI service" }, { status: 502 })
    }
    console.error("CV analysis error:", error)
    return NextResponse.json({ error: "Failed to analyze CV. Please try again." }, { status: 500 })
  }
}
