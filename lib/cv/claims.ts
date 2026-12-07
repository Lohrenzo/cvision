/**
 * Guard against the AI inventing legal or eligibility facts about the candidate.
 *
 * Statements like "UK national", "full right to work", "no sponsorship required", "SC cleared"
 * or "full UK driving licence" can get an application rejected, or a job offer withdrawn,
 * if they're wrong. Job adverts often mention them ("we can't offer sponsorship"), and the
 * AI is tempted to echo them back. So after every generation, any such statement that the
 * candidate's own CV or notes don't contain is removed in code.
 */

type ClaimKind = { label: string; pattern: RegExp }

/** The kinds of claim we never let the AI make up. Global regexes: used with matchAll. */
export const SENSITIVE_CLAIMS: ClaimKind[] = [
  {
    label: "nationality or citizenship",
    pattern:
      /\b(?:(?:UK|U\.K\.|British|English|Scottish|Welsh|Irish|EU|EEA|European|US|U\.S\.|American|Canadian|Australian|[A-Z][a-z]+(?:ian|ish|ese|an|i))\s+(?:national|citizen|passport(?:\s+holder)?)|nationality|citizenship|dual\s+national)\b/gi,
  },
  {
    label: "right to work, visa or sponsorship",
    pattern:
      /\b(?:right\s+to\s+work|(?:eligible|eligibility|authori[sz]ed|permitted|entitled)\s+to\s+work|work\s+authori[sz]ation|work\s+permit|visa|sponsorship|sponsor(?:ed)?|settled\s+status|pre-settled\s+status|indefinite\s+leave(?:\s+to\s+remain)?|ILR|green\s+card|leave\s+to\s+remain|biometric\s+residence\s+permit|BRP|share\s+code)\b/gi,
  },
  {
    label: "security clearance or vetting",
    pattern: /\b(?:security\s+clear(?:ance|ed)|(?:SC|DV|CTC|NPPV\d?)\s+(?:clear(?:ance|ed)|vetted|vetting)|BPSS|developed\s+vetting|vetted|top\s+secret)\b/gi,
  },
  {
    label: "DBS or background check",
    pattern: /\b(?:(?:enhanced|basic|standard)\s+)?(?:DBS|CRB|PVG)(?:\s+(?:check(?:ed)?|certificate|cleared))?\b/gi,
  },
  {
    label: "driving licence",
    pattern: /\b(?:(?:full|clean|valid)\s+)?(?:UK\s+|EU\s+)?(?:driving|driver'?s)\s+licen[cs]e\b|\bown\s+(?:car|vehicle|transport)\b/gi,
  },
  {
    label: "age or date of birth",
    pattern: /\b(?:date\s+of\s+birth|D\.?O\.?B\.?|born\s+(?:in|on)\s+\d|aged?\s+\d{2})\b/gi,
  },
]

const squash = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()

/**
 * Sensitive phrases in `text` that the candidate's own words (`source`) don't contain.
 * The exact phrase must appear in the source: "visa" in the CV doesn't allow "no visa required",
 * but it's a deliberate trade-off: matching wording rather than meaning, so it never lets
 * something through that the candidate didn't write. The rewrite prompt asks the model to
 * keep the candidate's wording for these statements.
 */
export function unsupportedClaims(text: string, source: string) {
  const sourceText = ` ${squash(source)} `
  const found: { label: string; phrase: string }[] = []
  for (const { label, pattern } of SENSITIVE_CLAIMS) {
    for (const match of text.matchAll(pattern)) {
      const phrase = match[0]
      if (!sourceText.includes(` ${squash(phrase)} `)) found.push({ label, phrase })
    }
  }
  return found
}

/** Whether a keyword is an eligibility requirement (right to work, clearance...) rather than a skill */
export function isEligibilityTerm(keyword: string) {
  return SENSITIVE_CLAIMS.some(({ pattern }) => {
    pattern.lastIndex = 0
    return pattern.test(keyword)
  })
}

type Removal = { label: string; text: string }

/** Splits text into sentences, keeping each sentence's punctuation */
const sentences = (text: string) => text.match(/[^.!?]+(?:[.!?]+|$)\s*/g) ?? [text]

const DEFAULT_SKIP = ["name", "email", "phone", "url", "link", "links"]

/**
 * Walks any JSON-like value and removes text that `find` objects to: list items (bullets,
 * skills, certifications...) are dropped whole, and in longer text (summary, paragraphs) only
 * the offending sentence is dropped. `find` returns a label for each problem, or [] if fine.
 * Keys in `skip` (e.g. "name") are left alone. Returns the cleaned copy and what was removed.
 */
export function removeMatching<T>(value: T, find: (text: string) => string[], skip: string[] = DEFAULT_SKIP) {
  const removed: Removal[] = []

  const cleanText = (text: string): string => {
    if (!find(text).length) return text
    const kept = sentences(text).filter((sentence) => {
      const labels = find(sentence)
      labels.forEach((label) => removed.push({ label, text: sentence.trim() }))
      return labels.length === 0
    })
    return kept.join("").trim()
  }

  const walk = (node: unknown): unknown => {
    if (typeof node === "string") return cleanText(node)
    if (Array.isArray(node)) {
      return node
        .filter((item) => {
          if (typeof item !== "string") return true
          const labels = find(item)
          labels.forEach((label) => removed.push({ label, text: item }))
          return labels.length === 0
        })
        .map(walk)
    }
    if (node && typeof node === "object") {
      return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, skip.includes(key) ? child : walk(child)]))
    }
    return node
  }

  return { value: walk(value) as T, removed }
}

/** Removes nationality, visa, clearance and similar statements the source doesn't make */
export function removeUnsupportedClaims<T>(value: T, source: string, skip: string[] = DEFAULT_SKIP) {
  return removeMatching(value, (text) => unsupportedClaims(text, source).map(({ label }) => label), skip)
}

/**
 * Removes the items or sentences a fact-check flagged, matched by their text (case and
 * punctuation ignored). A flagged passage matches text that contains it, or text it contains
 * if that text is long enough to be a sentence, so a short skill like "SQL" is never removed
 * just because it appears inside a flagged bullet.
 */
/** Fields that identify an entry: removing them would leave a blank, so the fix pass handles those instead */
const STRUCTURAL = ["headline", "title", "company", "institution", "qualification", "location", "start", "end", "category", "heading", "contact"]

export function removeFlaggedText<T>(value: T, flagged: string[], skip: string[] = [...DEFAULT_SKIP, ...STRUCTURAL]) {
  const targets = flagged.map(squash).filter((f) => f.length >= 3)
  return removeMatching(
    value,
    (text) => {
      const t = squash(text)
      if (!t) return []
      const hit = targets.some((f) => t === f || (f.length >= 12 && t.includes(f)) || (t.length >= 40 && f.includes(t)))
      return hit ? ["unsupported claim"] : []
    },
    skip,
  )
}
