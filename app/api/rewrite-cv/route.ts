import { NoOutputGeneratedError } from "ai"
import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/auth"
import { consume, tooManyRequests } from "@/lib/rate-limit"
import { rewriteCV } from "@/lib/cv/rewrite"
import { cvInputSchema } from "@/lib/cv/schema"

// Rewriting, re-scoring and possibly revising takes several AI calls
export const maxDuration = 180

const strings = z.array(z.string().max(300)).max(60)

const analysisSchema = z.object({
  overallScore: z.number(),
  matchPercentage: z.number(),
  strengths: strings,
  weaknesses: strings,
  missingSkills: strings,
  recommendations: strings,
  keywordMatch: z.object({ matched: strings, missing: strings }),
  summary: z.string().max(3000),
})

const requestSchema = z.object({
  originalCV: z.string().trim().min(1).max(60_000),
  jobRole: z.string().trim().min(1).max(200),
  jobDescription: z.string().trim().max(30_000).optional(),
  analysis: z.object({
    overallScore: z.number(),
    matchPercentage: z.number(),
    strengths: strings,
    weaknesses: strings,
    missingSkills: strings,
    recommendations: strings,
    keywordMatch: z.object({ matched: strings, missing: strings }),
    summary: z.string().max(3000),
    jobKeywords: strings.optional(),
  }),
  // Suggested keywords the user has said they really have
  confirmedSkills: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
  // The user's own corrections and instructions (typed or dictated)
  notes: z.string().trim().max(3000).optional(),
  // The last rewrite, when the user is asking for changes to it
  previous: z.object({ cv: cvInputSchema, analysis: analysisSchema }).optional(),
})

/**
 * CV Rewrite API Route
 *
 * Rewrites the CV for the role as structured data, scores it with the same analysis
 * used for uploaded CVs, and revises it once if it's below target.
 * The browser then asks /api/cv-export for a PDF or Word file in the chosen template.
 *
 * With `previous` and `notes`, it updates the last rewrite following the user's instructions.
 * Any nationality, visa, clearance or similar statement the user's CV or notes don't make
 * is removed before the CV is returned.
 *
 * Returns: { cv, suggestedKeywords, changes, before, after }
 */
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 })
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Original CV, job role, and analysis are required" }, { status: 400 })
  }

  // Checked after validation, so malformed requests don't use up the allowance
  const limit = await consume("rewrite", session.user.id ?? session.user.email ?? "")
  if (!limit.ok) return tooManyRequests(limit)

  try {
    const result = await rewriteCV({
      ...parsed.data,
      jobDescription: parsed.data.jobDescription || undefined,
      notes: parsed.data.notes || undefined,
    })
    return NextResponse.json(result)
  } catch (error) {
    // A failed rewrite doesn't count against the user
    await limit.refund()
    if (NoOutputGeneratedError.isInstance(error)) {
      return NextResponse.json({ error: "The AI service returned an invalid response. Please try again." }, { status: 502 })
    }
    console.error("CV rewrite failed:", error)
    return NextResponse.json({ error: "Failed to rewrite CV. Please try again." }, { status: 500 })
  }
}
