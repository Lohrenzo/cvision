import { NoOutputGeneratedError } from "ai"
import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/auth"
import { consume, tooManyRequests } from "@/lib/rate-limit"
import { writeCoverLetter } from "@/lib/cv/letter"
import { cvInputSchema } from "@/lib/cv/schema"

// Writing plus, sometimes, one revision pass
export const maxDuration = 90

const optionalText = (max: number) => z.string().trim().max(max).optional()

const requestSchema = z.object({
  originalCV: z.string().trim().min(1).max(60_000),
  jobRole: z.string().trim().min(1).max(200),
  jobDescription: optionalText(30_000),
  // The rewritten CV, if the user made one, so the letter matches it
  cv: cvInputSchema.optional(),
  companyName: optionalText(160),
  hiringManager: optionalText(120),
  notes: optionalText(2000),
})

/**
 * Cover Letter API Route
 *
 * Writes a cover letter for the role from the user's CV (and their optional notes).
 * Returns the letter as structured data; /api/cv-export turns it into a PDF or Word file.
 */
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 })
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Your CV and the job role are required" }, { status: 400 })
  }

  const limit = await consume("coverLetter", session.user.id ?? session.user.email ?? "")
  if (!limit.ok) return tooManyRequests(limit)

  // Empty strings mean "not given"
  const { jobDescription, companyName, hiringManager, notes, ...rest } = parsed.data
  try {
    const letter = await writeCoverLetter({
      ...rest,
      jobDescription: jobDescription || undefined,
      companyName: companyName || undefined,
      hiringManager: hiringManager || undefined,
      notes: notes || undefined,
    })
    return NextResponse.json(letter)
  } catch (error) {
    await limit.refund()
    if (NoOutputGeneratedError.isInstance(error)) {
      return NextResponse.json({ error: "The AI service returned an invalid response. Please try again." }, { status: 502 })
    }
    console.error("Cover letter failed:", error)
    return NextResponse.json({ error: "Couldn't write the cover letter. Please try again." }, { status: 500 })
  }
}
