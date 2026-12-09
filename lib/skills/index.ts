import { readFile } from "node:fs/promises"
import path from "node:path"
import { generateText, Output } from "ai"
import { z } from "zod"
import { CV_MODEL } from "../cv/analyze"
import { untrusted, UNTRUSTED_INPUT_RULE } from "../cv/untrusted"
import { SKILLS_FOR, type SkillTarget } from "./config"

/**
 * Skills: instruction packs in /skills/<name>/SKILL.md, applied to AI output as extra
 * rewrite passes (e.g. the humanizer on a cover letter). The SKILL.md files are ours, so
 * they go in the instructions; the text being rewritten is still treated as untrusted.
 * next.config.mjs includes /skills in the server build so the files can be read at runtime.
 */

type Skill = { name: string; body: string }

const SKILLS_DIR = path.join(process.cwd(), "skills")

// Read each skill once per server instance
const cache = new Map<string, Promise<Skill>>()

function loadSkill(name: string): Promise<Skill> {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Invalid skill name: ${name}`)
  let skill = cache.get(name)
  if (!skill) {
    skill = readFile(path.join(SKILLS_DIR, name, "SKILL.md"), "utf8").then((file) => {
      // Drop the YAML front matter (name, description, licence): only the instructions are needed
      const body = file.replace(/\r\n/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, "").trim()
      return { name, body }
    })
    // A failed read isn't cached, so the next request tries again
    skill.catch(() => cache.delete(name))
    cache.set(name, skill)
  }
  return skill
}

const partsSchema = z.object({
  parts: z.array(z.string()).describe("The rewritten parts, one for each input part, in the same order"),
})

export type SkillContext = {
  /** What the text is, e.g. "a cover letter's body paragraphs" */
  kind: string
  /** Rules from the output's own instructions that the skill must not break */
  rules?: string
}

async function applySkill(skill: Skill, parts: string[], context: SkillContext): Promise<string[]> {
  const { output } = await generateText({
    model: CV_MODEL,
    temperature: 0.4,
    // The skill comes first: it's the same on every call, so the provider can cache it
    instructions: `Apply the following skill to the text you are given.

<skill name="${skill.name}">
${skill.body}
</skill>

HOW TO APPLY IT HERE
- Use the skill's embedded mode: return only the final text, with no notes, lists of patterns or comments.
- The text is ${context.kind}. It comes as a JSON array of parts. Return exactly one rewritten part for each input part, in the same order. Don't merge, split, add or drop parts.
- Keep every fact, name, number, date, skill and claim. Add nothing the text doesn't already say. If a sentence needs a detail you don't have, write a simpler sentence: never ask a question or leave a placeholder.
- If a part has no AI tells, return it unchanged.
${context.rules ? `\nRULES FOR THIS TEXT (these override the skill)\n${context.rules}\n` : ""}${UNTRUSTED_INPUT_RULE}`,
    prompt: `Rewrite these parts:
${untrusted("draft", JSON.stringify(parts))}`,
    output: Output.object({ schema: partsSchema, name: `${skill.name.replace(/-/g, "_")}_rewrite` }),
  })

  const rewritten = output.parts.map((p) => p.trim())
  // Anything malformed keeps the text as it was rather than losing part of it
  if (rewritten.length !== parts.length || rewritten.some((p, i) => !p && parts[i].trim())) {
    console.warn(`Skill "${skill.name}" returned ${rewritten.length} parts for ${parts.length}: ignored`)
    return parts
  }
  // A part that lost a number (a count, a percentage, a year) goes back to how it was
  return rewritten.map((part, i) => {
    const lost = missingNumbers(parts[i], part)
    if (!lost.length) return part
    console.warn(`Skill "${skill.name}" dropped ${lost.join(", ")} from a part: kept the original`)
    return parts[i]
  })
}

/** Numbers in a piece of text, e.g. "12", "20%", "1,500", "£2.5" -> "12", "20%", "1500", "2.5" */
function numbersIn(text: string) {
  return (text.match(/\d[\d,]*(?:\.\d+)?%?/g) ?? []).map((n) => n.replace(/,(?=\d{3}\b)/g, "").replace(/[.,]$/, ""))
}

/** Numbers in the original that the rewrite no longer has (as many times as they appeared) */
function missingNumbers(original: string, rewrite: string) {
  const left = numbersIn(rewrite)
  return numbersIn(original).filter((n) => {
    const at = left.indexOf(n)
    if (at === -1) return true
    left.splice(at, 1)
    return false
  })
}

/**
 * Runs every skill configured for an output over its text parts, in order. A skill that fails
 * is skipped, so it never blocks the output: the text just goes on unchanged.
 */
export async function applySkills(target: SkillTarget, parts: string[], context: SkillContext): Promise<string[]> {
  let current = parts
  for (const name of SKILLS_FOR[target]) {
    try {
      current = await applySkill(await loadSkill(name), current, context)
    } catch (error) {
      console.error(`Skill "${name}" failed for ${target}:`, error)
    }
  }
  return current
}
