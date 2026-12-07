// Prompt for "Build my plan" (UC-4, ADR-0011). Preeti's choice: the model writes the plan
// and the grounding guard checks it (ADR-0009); a plan written by code is the fallback.
// Everything the plan may say is worked out in code first: why each career fits, the
// skills, and a short list of next-step ideas drawn only from the data. There is no
// typed user text in this prompt: the answers are fixed choices.
// Pure: only type imports, so it can be unit-tested with `node --test`.

import type { CareerProfile, SkillComparison } from "../../data/retrieval.ts";
import { ACTIVITIES, chosenInterests, jobZoneLabel, SCHOOLING, type FitAnswers } from "../fit.ts";
import { exploreRecord } from "./explore.ts";

export const PLAN_SYSTEM = `You are a career coach inside a career-exploration app. Write a short next-step plan the user can keep.

RULES (these never change):
1. Use ONLY the facts in the RECORD. Do not use your own knowledge, even if you are sure it is true.
2. Cite every fact: end each part with that occupation's O*NET-SOC code in brackets, for example (29-1141.00).
3. For each career, in the order given, write a heading line "**<title> (<code>)**", then these short parts:
   - Why it fits: only from "why_it_fits".
   - Skills: if "skills_that_carry_over" is present, call them skills typical for the past job's title, then name the "skills_to_build". Otherwise name the "main_skills" as skills this career uses. Never write "your skills" or "you have", and never say the person has any skill.
   - Education and training: the "job_zone" label and its "education" text.
   - Pay and outlook: only the median annual pay from "pay", and the employment change and openings per year from "outlook", with the source and year given there. If a field says "not in data", say that it isn't in my data. If there is a "note", say what it says in plain words. Copy every figure exactly as written: never round, estimate, average, calculate or invent a number.
   - Next steps: 2 or 3 steps taken from "next_step_ideas". You may reword them in plain words but add nothing. Never name schools, programs, employers, websites, places or job openings.
4. Plain, friendly words. Each part is one short line: one sentence, or a list of up to 3 items. Under 120 words per career. Put the code once at the end of each part, not after every item.
5. End with a line "Sources:" listing the title and O*NET-SOC code of every occupation, and the BLS sources you used.`;

export type PlanCareer = {
  profile: CareerProfile;
  /** Only when the plan starts from a past job (UC-3). */
  comparison: SkillComparison | null;
  whyItFits: string[];
  nextStepIdeas: string[];
};

const zoneOf = (p: CareerProfile) => jobZoneLabel(p.job_zone?.zone ?? null, p.job_zone?.name ?? null);

/** Why each career fits, from the user's fixed answers or past job and the O*NET record only. */
export function whyItFits(p: CareerProfile, answers: FitAnswers | null, past: CareerProfile | null, cmp: SkillComparison | null): string[] {
  const reasons: string[] = [];
  if (answers) {
    const shared = chosenInterests(answers).filter((i) => p.interests.includes(i));
    for (const i of shared) reasons.push(`Matches your interest in ${ACTIVITIES[i].short} (${i}).`);
    if (answers.schooling && p.job_zone) {
      const ok = (SCHOOLING[answers.schooling].zones as readonly number[]).includes(p.job_zone.zone);
      reasons.push(
        ok
          ? `Its preparation level fits the schooling you're open to (${SCHOOLING[answers.schooling].label.toLowerCase()}).`
          : `It usually needs more preparation than the schooling you said you're open to (${SCHOOLING[answers.schooling].label.toLowerCase()}).`
      );
    }
  }
  if (past && cmp) {
    reasons.push(
      `${cmp.shared_count} of its ${cmp.needed_count} important skills and knowledge areas are also typical for ${past.title} (${past.onet_soc_code}).`
    );
  }
  if (reasons.length === 0) reasons.push("You picked this career to look into.");
  return reasons;
}

/** 2-4 next steps drawn only from the data: skills to build, the Job Zone's training, the O*NET profile. */
export function nextStepIdeas(p: CareerProfile, cmp: SkillComparison | null): string[] {
  const toBuild = (cmp ? cmp.gaps : p.skills).slice(0, 2);
  const ideas: string[] = [];
  if (toBuild.length) ideas.push(`Build skills in ${toBuild.join(" and ")}.`);
  const zone = zoneOf(p);
  if (zone && p.job_zone?.education) ideas.push(`Look into the training this career needs (${zone}). ${p.job_zone.education}`);
  // A pointer to the tasks, not a task itself: a long O*NET task sentence got copied word for word
  // into the plan's next steps (Preeti's review, Dec 6, 2026). The source list links to this page.
  ideas.push(`Read the list of daily tasks on the O*NET page for ${p.title} (${p.onet_soc_code}).`);
  return ideas;
}

export function planCareers(
  profiles: CareerProfile[],
  comparisons: SkillComparison[],
  answers: FitAnswers | null,
  past: CareerProfile | null
): PlanCareer[] {
  return profiles.map((profile) => {
    const comparison = past ? comparisons.find((c) => c.onet_soc_code === profile.onet_soc_code) ?? null : null;
    return {
      profile,
      comparison,
      whyItFits: whyItFits(profile, answers, past, comparison),
      nextStepIdeas: nextStepIdeas(profile, comparison),
    };
  });
}

/** The record the model sees. Education breakdowns are left out: the plan uses the Job Zone only. */
export function planRecord(careers: PlanCareer[], past: CareerProfile | null) {
  return {
    past_job: past ? { meaning: "the user's most recent job", title: past.title, onet_soc_code: past.onet_soc_code } : "not given",
    careers: careers.map(({ profile: p, comparison: c, whyItFits, nextStepIdeas }) => {
      const { pay, outlook } = exploreRecord(p);
      return {
        onet_soc_code: p.onet_soc_code,
        title: p.title,
        why_it_fits: whyItFits,
        ...(c
          ? { skills_that_carry_over: c.shared_skills, skills_to_build: c.gaps.slice(0, 3) }
          : { main_skills: p.skills.slice(0, 5) }),
        job_zone: p.job_zone ? { label: zoneOf(p), education: p.job_zone.education ?? "not in data" } : "not in data",
        pay,
        outlook,
        next_step_ideas: nextStepIdeas,
      };
    }),
  };
}

export function planUserMessage(careers: PlanCareer[], past: CareerProfile | null): string {
  const titles = careers.map((c) => c.profile.title).join("; ");
  return `RECORD (O*NET 31.0 Database, with BLS pay and outlook):
<record>
${JSON.stringify(planRecord(careers, past), null, 1)}
</record>

Write my next-step plan for: ${titles}.`;
}
