import { generateText, Output } from "ai"
import { openai } from "@ai-sdk/openai"
import { z } from "zod"
import { isEligibilityTerm } from "./claims"
import { untrusted, UNTRUSTED_INPUT_RULE } from "./untrusted"

/**
 * The model used for analysing and rewriting CVs. gpt-4.1 follows the rewrite rules more
 * reliably than gpt-4o and costs less. Override with the CV_AI_MODEL environment variable.
 * (Reasoning models such as the gpt-5 family ignore the temperature setting.)
 */
export const CV_MODEL = openai(process.env.CV_AI_MODEL || "gpt-4.1")

/**
 * What the model returns. Scores are per criterion against a fixed rubric;
 * the final scores and the keyword match are worked out in code (see analyzeCV), so the
 * same CV gets the same keyword result every time.
 */
const modelSchema = z.object({
  jobKeywords: z
    .array(z.string())
    .describe(
      "The 12-25 most important keywords an ATS would search for in this job: hard skills, tools, technologies, methods, certifications, and the job title. Use the exact wording from the job description (or the standard industry term when there is no description). Short terms only, 1-4 words each. Never include eligibility requirements (right to work, visa or sponsorship, nationality, security clearance, DBS, driving licence): they're facts about the candidate, not skills."
    ),
  scores: z.object({
    skills: z.number().min(0).max(100).describe("How well the CV's demonstrated skills cover what the job needs"),
    experience: z.number().min(0).max(100).describe("How relevant and sufficient the experience is for the role and level"),
    achievements: z.number().min(0).max(100).describe("Use of strong action verbs and measurable results"),
    presentation: z.number().min(0).max(100).describe("Clarity, structure, standard section headings, concision, ATS-friendliness"),
  }),
  strengths: z.array(z.string()).describe("3-5 key strengths for this role"),
  weaknesses: z.array(z.string()).describe("Up to 5 real weaknesses for this role. Empty if there are none worth raising."),
  missingSkills: z.array(z.string()).describe("Up to 6 important skills for the role that the CV doesn't show. Empty if none."),
  recommendations: z.array(z.string()).describe("Up to 6 specific, actionable recommendations. Empty if the CV needs no changes."),
  summary: z.string().describe("2-3 sentence summary of the analysis"),
})

/** Shape returned to the browser (unchanged from before, so the results page still works) */
export type CVAnalysisResult = {
  overallScore: number
  matchPercentage: number
  strengths: string[]
  weaknesses: string[]
  missingSkills: string[]
  recommendations: string[]
  keywordMatch: { matched: string[]; missing: string[] }
  summary: string
}

const RUBRIC = `
Score each criterion from 0 to 100 using this rubric. Be consistent: the same CV must always get the same scores.
- 90-100: fully meets or exceeds what the role needs, with clear evidence.
- 75-89: meets most needs; small gaps.
- 60-74: partly meets needs; noticeable gaps.
- 40-59: significant gaps.
- 0-39: little relevant evidence.

Criteria:
- skills: demonstrated skills versus the skills the job needs. Only count skills the CV shows evidence of.
- experience: relevance, seniority and length of experience versus the role.
- achievements: bullets start with strong action verbs and show measurable results (numbers, %, scale, outcomes).
- presentation: clear structure, standard headings (Summary, Skills, Experience, Education), concise bullets, no clutter.

Judge only what's written. Don't reward or punish the layout of plain text, and don't invent problems:
if something is already good, say so and leave weaknesses, missing skills and recommendations short or empty.`

/** Lower-cases and turns anything that isn't a letter, digit, +, # or . into a space */
function normalise(value: string) {
  return ` ${value.toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").replace(/\s+/g, " ")} `
}

/**
 * Whether the CV text contains a keyword as whole words (case-insensitive).
 * A plural or singular form also counts: "dashboard" matches "dashboards".
 */
export function containsKeyword(normalisedText: string, keyword: string) {
  const term = normalise(keyword).trim().replace(/\.$/, "")
  if (!term) return false
  const variants = new Set([term, term.endsWith("s") ? term.slice(0, -1) : `${term}s`])
  return [...variants].some((variant) => normalisedText.includes(` ${variant} `) || normalisedText.includes(` ${variant}. `))
}

/** Splits keywords into those the CV contains and those it doesn't */
export function matchKeywords(cvText: string, keywords: string[]) {
  const text = normalise(cvText)
  const unique = [...new Map(keywords.map((k) => [k.trim().toLowerCase(), k.trim()])).values()].filter(Boolean)
  const matched = unique.filter((keyword) => containsKeyword(text, keyword))
  const missing = unique.filter((keyword) => !matched.includes(keyword))
  return { matched, missing }
}

/**
 * Analyses a CV against a role.
 *
 * - Job relevance = 40% skills + 30% experience + 30% keyword coverage
 * - Overall = 60% job relevance + 20% achievements + 20% presentation
 *
 * Pass `jobKeywords` to score against a known keyword list (used when re-scoring a
 * rewritten CV, so before and after are measured against the same keywords).
 */
export async function analyzeCV(input: {
  cvText: string
  jobRole: string
  jobDescription?: string
  jobKeywords?: string[]
}): Promise<CVAnalysisResult & { jobKeywords: string[] }> {
  const { cvText, jobRole, jobDescription } = input

  const { output } = await generateText({
    model: CV_MODEL,
    temperature: 0,
    instructions: `You are an experienced recruiter and ATS (applicant tracking system) specialist who scores CVs against a job.\n${RUBRIC}\n${UNTRUSTED_INPUT_RULE}`,
    prompt: `Target role:
${untrusted("target_role", jobRole)}
${jobDescription ? `\nJob description:\n${untrusted("job_description", jobDescription)}\n` : "\n(No job description given: judge against typical requirements for this role.)\n"}
CV:
${untrusted("candidate_cv", cvText)}`,
    output: Output.object({ schema: modelSchema, name: "cv_analysis" }),
  })

  // Eligibility requirements aren't keywords to work in: claiming them falsely is far worse than missing them
  const jobKeywords = (input.jobKeywords?.length ? input.jobKeywords : output.jobKeywords).filter((k) => !isEligibilityTerm(k))
  const keywordMatch = matchKeywords(cvText, jobKeywords)
  const coverage = jobKeywords.length ? (keywordMatch.matched.length / jobKeywords.length) * 100 : 0

  const { skills, experience, achievements, presentation } = output.scores
  const matchPercentage = Math.round(0.4 * skills + 0.3 * experience + 0.3 * coverage)
  const overallScore = Math.round(0.6 * matchPercentage + 0.2 * achievements + 0.2 * presentation)

  return {
    overallScore,
    matchPercentage,
    strengths: output.strengths,
    weaknesses: output.weaknesses,
    missingSkills: output.missingSkills,
    recommendations: output.recommendations,
    keywordMatch,
    summary: output.summary,
    jobKeywords,
  }
}
