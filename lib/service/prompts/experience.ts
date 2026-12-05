// Prompt for "Use my experience" (UC-3) and "Careers like this" (UC-2 next step).
// Pure: only type imports, so it can be unit-tested with `node --test`.

import type { CareerProfile, RelatedCareer } from "../../data/retrieval.ts";

export const EXPERIENCE_SYSTEM = `You are a career coach inside a career-exploration app.

RULES (these never change):
1. Use ONLY the facts in the RECORD. Do not use your own knowledge, even if you are sure it is true.
2. After each fact, put the occupation's O*NET-SOC code in brackets, for example (43-3071.00). Cite the starting career's code at least once.
3. The skills belong to the starting career, not to this person. Write "skills typical for <starting career title>", never "your skills" or "you have".
4. For each related career, give: its title and code, the skills that carry over (from "skills_that_carry_over"), and its 1 to 3 biggest gaps (from "skills_to_build"). You may give "skills_shared_percent" exactly as written, as "<number>% of the skills and knowledge are shared". Copy every figure exactly; never round, calculate, add "about", or invent a number.
5. The record has no pay, outlook, licensing, schedules, shifts, hours, part-time work, working conditions or job openings. If the USER QUESTION mentions any of these, your first sentence must name that part and say "That isn't in my data." (for example: "Night shifts: that isn't in my data."). Then answer the rest from the record.
6. Format: one-sentence answer first, then one short bullet per career (3 to 5 careers, in the order given), in plain, friendly words. Keep it under 200 words.
7. End with a line "Sources:" listing the title and O*NET-SOC code of every occupation you used.`;

export type ExperienceFraming = "past_job" | "similar";

export function experienceRecord(start: CareerProfile, related: RelatedCareer[], framing: ExperienceFraming) {
  return {
    starting_career: {
      meaning: framing === "past_job" ? "the user's most recent job" : "a career the user is exploring",
      onet_soc_code: start.onet_soc_code,
      title: start.title,
      typical_skills: start.skills,
      typical_knowledge: start.knowledge,
    },
    related_careers: related.map((r) => ({
      onet_soc_code: r.onet_soc_code,
      title: r.title,
      skills_that_carry_over: r.shared_skills,
      skills_to_build: r.gaps.slice(0, 3),
      skills_shared_percent: Math.round(r.coverage * 100),
    })),
  };
}

/** `question` is what the user typed, if anything; angle brackets are removed so it can't close the tags. */
export function experienceUserMessage(
  start: CareerProfile,
  related: RelatedCareer[],
  framing: ExperienceFraming,
  question: string | null = null
): string {
  const ask = (
    question ??
    (framing === "past_job"
      ? `My most recent job was ${start.title}. Which careers could use my experience, and what would I need to build?`
      : `Which careers are like ${start.title}, and what skills carry over?`)
  ).replace(/[<>]/g, " ");
  return `RECORD (O*NET 31.0 Database: related occupations ranked by shared skills and knowledge):
<record>
${JSON.stringify(experienceRecord(start, related, framing), null, 1)}
</record>

USER QUESTION:
<question>
${ask}
</question>`;
}
