import { generateText, NoOutputGeneratedError, Output } from "ai"
import { openai } from "@ai-sdk/openai"
import { z } from "zod"
import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"

/**
 * Shape of the analysis returned to the client.
 * The model is constrained to this schema (structured output), so no JSON parsing is needed.
 * OpenAI strict schemas don't allow optional fields, so every field is required.
 */
const analysisSchema = z.object({
  overallScore: z.number().min(0).max(100).describe("Overall CV quality score, 0-100"),
  matchPercentage: z.number().min(0).max(100).describe("How well the CV matches the job, 0-100"),
  strengths: z.array(z.string()).describe("3-5 key strengths"),
  weaknesses: z.array(z.string()).describe("3-5 areas for improvement"),
  missingSkills: z.array(z.string()).describe("4-6 important skills missing from the CV"),
  recommendations: z.array(z.string()).describe("4-6 specific, actionable recommendations"),
  keywordMatch: z.object({
    matched: z.array(z.string()).describe("Job-relevant keywords found in the CV"),
    missing: z.array(z.string()).describe("Important keywords missing from the CV"),
  }),
  summary: z.string().describe("2-3 sentence executive summary of the analysis"),
})

export type CVAnalysisResult = z.infer<typeof analysisSchema>

/**
 * CV Analysis API Route
 *
 * Analyzes a CV against job requirements using AI
 *
 * @param request - Next.js request object containing:
 *   - jobRole: string - The target job role
 *   - jobDescription: string (optional) - Detailed job description
 *   - cvText: string - The CV content to analyze
 *
 * @returns JSON response matching analysisSchema
 */
export async function POST(request: NextRequest) {
  try {
    // Require an authenticated session
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 })
    }

    // Extract request data
    const { jobRole, jobDescription, cvText } = await request.json()

    // Validate required fields
    if (!jobRole || !cvText) {
      return NextResponse.json({ error: "Job role and CV text are required" }, { status: 400 })
    }

    // Construct analysis prompt
    const prompt = `
You are an expert CV analyst and recruiter. Analyze the provided CV against the job role${jobDescription ? " and job description" : ""}.

Job Role: ${jobRole}
${jobDescription ? `Job Description: ${jobDescription}` : ""}

CV Content:
${cvText}

Provide a comprehensive analysis. Focus on:
1. Relevance to the specific job role
2. Skills alignment
3. Experience match
4. Keyword optimization
5. Areas for improvement
6. Specific, actionable recommendations

Be thorough, constructive, and provide valuable insights that will help improve the CV's effectiveness for this role.
`

    // Generate a typed analysis using structured output
    const { output: analysis } = await generateText({
      model: openai("gpt-4o"),
      instructions: "You are a professional CV analyst and recruiter.",
      prompt,
      output: Output.object({ schema: analysisSchema, name: "cv_analysis" }),
    })

    // Check if user is authenticated to save analysis
    // const session = getSessionFromRequest(request)
    // if (session) {
    //   try {
    //     // Save analysis to database for authenticated users
    //     await saveCVAnalysis({
    //       user_id: session.userId,
    //       job_role: jobRole,
    //       job_description: jobDescription || null,
    //       original_cv: cvText,
    //       analysis_results: analysis,
    //       overall_score: analysis.overallScore,
    //       match_percentage: analysis.matchPercentage,
    //     })
    //   } catch (dbError) {
    //     console.error("Failed to save analysis to database:", dbError)
    //     // Continue without failing the request
    //   }
    // }

    return NextResponse.json(analysis)
  } catch (error) {
    // console.error("CV analysis error:", error)

    // The model didn't return a result matching the schema
    if (NoOutputGeneratedError.isInstance(error)) {
      return NextResponse.json({ error: "Invalid response format from AI service" }, { status: 502 })
    }

    return NextResponse.json({ error: "Failed to analyze CV. Please try again." }, { status: 500 })
  }
}
