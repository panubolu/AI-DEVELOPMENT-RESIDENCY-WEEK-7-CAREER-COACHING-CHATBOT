// "Find careers that fit me" (UC-1, ADR-0011): the guided answers, how they map to
// O*NET data, and the shortlist. Preeti's choice: the shortlist is written by code, not
// the model, so every line comes straight from the records (no model call, no cost).
// Pure: only type imports, so it can be unit-tested with `node --test`.

import type { InterestMatch } from "../data/retrieval.ts";
import { RIASEC, type Interest } from "../data/validate.ts";
import type { ChatEvent, Option } from "./events.ts";

// ------------------------------------------------------------------ the answers

/** Question 1: people, information, or things and tools -> Holland interest types. */
export const WORK_WITH = {
  people: { label: "People", interests: ["Social", "Enterprising"] },
  information: { label: "Information", interests: ["Investigative", "Conventional"] },
  things: { label: "Things and tools", interests: ["Realistic"] },
} as const satisfies Record<string, { label: string; interests: readonly Interest[] }>;

/** Question 2: indoors, outdoors or a mix -> O*NET work context items to rank higher. */
export const SETTINGS = {
  indoors: { label: "Indoors", context: ["4.C.2.a.1.a"], reason: "often indoors" },
  outdoors: { label: "Outdoors", context: ["4.C.2.a.1.c"], reason: "often outdoors" },
  mix: { label: "A mix", context: null, reason: null },
} as const;

/** Question 3: activities in plain words, one per Holland interest type. */
export const ACTIVITIES: Record<Interest, { label: string; short: string }> = {
  Realistic: { label: "Hands-on work with tools, machines, plants or animals", short: "hands-on work" },
  Investigative: { label: "Researching, analyzing and solving problems", short: "solving problems" },
  Artistic: { label: "Creating, designing or performing", short: "creative work" },
  Social: { label: "Helping, teaching or caring for people", short: "helping people" },
  Enterprising: { label: "Leading, persuading or selling", short: "leading and persuading" },
  Conventional: { label: "Organizing information, records and details", short: "organizing details" },
};

/** Question 4: how much more schooling or training -> Job Zones up to that level (O*NET 31.0 merges 1 and 2). */
export const SCHOOLING = {
  short: { label: "A few months or less", zones: [1, 2] },
  one_to_two_years: { label: "A certificate or up to 2 years", zones: [1, 2, 3] },
  bachelors: { label: "A bachelor's degree", zones: [1, 2, 3, 4] },
  graduate: { label: "A graduate degree", zones: [1, 2, 3, 4, 5] },
} as const;

/**
 * Question 5: things to avoid -> O*NET work context items. A career is left out when any
 * of its items happens once a week or more (CX rating 4 or 5 of 5). Preeti's choice.
 */
export const AVOID = {
  angry_people: { label: "Dealing with angry people or conflict", context: ["4.C.1.d.2", "4.C.1.d.1"] },
  the_public: { label: "Serving customers or the public", context: ["4.C.1.b.1.f"] },
  hazards: { label: "Dangerous conditions or equipment", context: ["4.C.2.c.1.d", "4.C.2.c.1.e"] },
  bad_weather: { label: "Working outside in all weather", context: ["4.C.2.a.1.c"] },
  standing: { label: "Standing most of the day", context: ["4.C.2.d.1.b"] },
  sitting: { label: "Sitting most of the day", context: ["4.C.2.d.1.a"] },
  public_speaking: { label: "Speaking in public", context: ["4.C.1.a.2.c"] },
} as const;

export type WorkWith = keyof typeof WORK_WITH;
export type Setting = keyof typeof SETTINGS;
export type Schooling = keyof typeof SCHOOLING;
export type Avoid = keyof typeof AVOID;

/** "Not sure" is null (or an empty list): that answer then doesn't narrow or rank anything. */
export type FitAnswers = {
  work_with: WorkWith | null;
  setting: Setting | null;
  interests: Interest[];
  schooling: Schooling | null;
  avoid: Avoid[];
};

export const NO_ANSWERS: FitAnswers = { work_with: null, setting: null, interests: [], schooling: null, avoid: [] };

/**
 * The interest types to match on. The activities answer is the more specific one, so it
 * wins; "people, information or things" is used only when no activity was picked.
 */
export function chosenInterests(a: FitAnswers): Interest[] {
  if (a.interests.length) return a.interests;
  return a.work_with ? [...WORK_WITH[a.work_with].interests] : [];
}

export const SHORTLIST_SIZE = 5; // UC-1: the top 5 careers

/**
 * Matching ranks every career, so there is always a "top 5". Below 0.5 (an average O*NET
 * interest rating under 4 of 7, the middle of the scale) a career doesn't really fit, so it
 * is left out; UC-1: "if nothing matches well, say so and offer to relax one answer".
 */
export const GOOD_MATCH = 0.5;
export const goodMatches = (matches: InterestMatch[]) => matches.filter((m) => m.interest_score >= GOOD_MATCH);

/** The arguments for matchInterests (A3). */
export function matchInput(a: FitAnswers) {
  const avoid = [...new Set(a.avoid.flatMap((k) => AVOID[k].context))];
  return {
    interests: chosenInterests(a),
    jobZones: a.schooling ? [...SCHOOLING[a.schooling].zones] : null,
    workContext: a.setting ? SETTINGS[a.setting].context : null,
    avoidContext: avoid.length ? avoid : null,
    maxResults: SHORTLIST_SIZE,
  };
}

// ------------------------------------------------------------------ the shortlist

/** The first sentence of an O*NET description, cut at a word if it is still long. */
export function oneLine(description: string, max = 160): string {
  const first = description.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? description;
  if (first.length <= max) return first;
  return `${first.slice(0, first.lastIndexOf(" ", max - 1))}…`;
}

const joinWords = (words: string[]) =>
  words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/** "Job Zone 3: medium preparation needed" from O*NET's "Job Zone Three: Medium Preparation Needed". */
export function jobZoneLabel(zone: number | null, name: string | null): string | null {
  if (zone == null || !name) return null;
  const words = name.replace(/^Job Zone [^:]+:\s*/, "").toLowerCase();
  return `Job Zone ${zone === 2 ? "1-2" : zone}: ${words}`;
}

/** Why a career is on the list, from the user's answers and the career's O*NET record only. */
export function whyItFits(m: InterestMatch, a: FitAnswers): string {
  const chosen = chosenInterests(a);
  const strong = chosen.filter((i) => m.top_interests?.includes(i));
  const parts = [
    strong.length
      ? `fits your interest in ${joinWords(strong.map((i) => ACTIVITIES[i].short))} (${strong.join(", ")})`
      : `partly fits your interests (${chosen.join(", ")})`,
  ];
  // context_score 0.75 = rated 4 of 5 by O*NET: once a week or more
  const setting = a.setting ? SETTINGS[a.setting] : null;
  if (setting?.reason && m.context_score != null && m.context_score >= 0.75) parts.push(setting.reason);
  return parts.join("; ");
}

/** The shortlist text. Every fact comes from the records and each career carries its code. */
export function shortlistText(matches: InterestMatch[], a: FitAnswers): string {
  const lines = [
    matches.length >= SHORTLIST_SIZE
      ? `Here are ${matches.length} careers in my data that fit your answers, best match first:`
      : `Only ${matches.length === 1 ? "1 career" : `${matches.length} careers`} in my data ${matches.length === 1 ? "fits" : "fit"} your answers well:`,
    "",
  ];
  matches.forEach((m, i) => {
    const zone = jobZoneLabel(m.job_zone, m.job_zone_name);
    lines.push(
      `${i + 1}. **${m.title}** (${m.onet_soc_code}): ${oneLine(m.description)}`,
      `   Why it fits: ${whyItFits(m, a)}.${zone ? ` ${zone}.` : ""}`
    );
  });
  if (a.avoid.length) {
    lines.push("", `I left out careers where O*NET says this happens once a week or more: ${a.avoid.map((k) => AVOID[k].label.toLowerCase()).join("; ")}.`);
  }
  return lines.join("\n");
}

// ------------------------------------------------------------------ what comes next

/** Just the five answers, copied field by field (the request object also carries `journey`). */
export const answersOnly = (a: FitAnswers): FitAnswers => ({
  work_with: a.work_with,
  setting: a.setting,
  interests: [...a.interests],
  schooling: a.schooling,
  avoid: [...a.avoid],
});

const fitRequest = (a: FitAnswers): NonNullable<Option["request"]> => ({ journey: "fit", ...answersOnly(a) });

/** UC-1 step 4: tell me more, build my plan, change my answers. */
export function fitNextSteps(matches: InterestMatch[], a: FitAnswers): Option[] {
  return [
    ...matches.slice(0, 2).map((m) => ({
      label: `Tell me more: ${m.title}`,
      request: { journey: "explore" as const, code: m.onet_soc_code, question: null },
    })),
    {
      label: "Build my plan",
      request: { journey: "plan", codes: matches.slice(0, 3).map((m) => m.onet_soc_code), answers: answersOnly(a), past_code: null },
    },
    { label: "Change my answers", start: "fit" },
  ];
}

/** No interest was picked ("not sure" twice): ask the activities question once, keeping the other answers. */
export function askActivities(a: FitAnswers): ChatEvent {
  return {
    type: "choices",
    question: "To find careers that fit, pick the kind of activity that sounds best to you.",
    options: RIASEC.map((i) => ({ label: ACTIVITIES[i].label, request: fitRequest({ ...a, interests: [i] }) })),
  };
}

/** UC-1 / UC-6: nothing fits every answer well. Offer to relax the answers that filter. */
export function noFitEvents(a: FitAnswers): ChatEvent[] {
  const relax: Option[] = [];
  if (a.avoid.length) relax.push({ label: "Don't leave anything out", request: fitRequest({ ...a, avoid: [] }) });
  if (a.schooling && a.schooling !== "graduate") {
    relax.push({ label: "Allow more schooling", request: fitRequest({ ...a, schooling: null }) });
  }
  relax.push({ label: "Change my answers", start: "fit" });
  return [
    { type: "text", delta: "None of the careers in my data fit all of your answers well. Relaxing one answer may help." },
    { type: "next_steps", options: relax },
    { type: "done" },
  ];
}
