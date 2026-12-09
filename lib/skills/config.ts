/**
 * Which skills run on which AI output, in order. Each name is a folder in /skills with a
 * SKILL.md inside (the same format as Claude skills, so one can be copied in as it is).
 *
 * To add a skill: put its folder in /skills, then add its name to the outputs it should run on.
 * To turn skills off for an output, make its list empty.
 */
export const SKILLS_FOR = {
  coverLetter: ["humanizer"],
  cvSummary: ["humanizer"],
} as const satisfies Record<string, readonly string[]>

export type SkillTarget = keyof typeof SKILLS_FOR
