// Career cards (D3) and a career's expandable sections (C2), laid out by code from the records
// (ADR-0017, Preeti's choice). No model writes any of it, so every fact is exact; the model only
// writes the short answer above the cards or sections. Pure, so it can be unit-tested with `node --test`.

import type { CareerProfile, InterestMatch, RelatedCareer } from "../data/retrieval.ts";
import type { CareerCard, ChatEvent, Section } from "./events.ts";
import { jobZoneLabel, oneLine, whyItFits, type FitAnswers } from "./fit.ts";
import { count, usd } from "./safe-summary.ts";

const wider = (match: "exact" | "wider_group", blsTitle: string) =>
  match === "wider_group" ? ` These figures are for the wider BLS group "${blsTitle}".` : "";

/**
 * "Median $43,350 a year (BLS OEWS, May 2025).", or the hourly median when BLS gives no yearly
 * figure (for example Actors, whose work is irregular), or that pay isn't in the data.
 */
export function payText(p: CareerProfile): string {
  const pay = p.pay;
  if (pay?.median_annual != null) {
    return `Median ${usd(pay.median_annual)} a year (BLS OEWS, May ${pay.data_year}).${wider(pay.match, pay.bls_title)}`;
  }
  if (pay?.median_hourly != null) {
    return `Median ${usd(pay.median_hourly)} an hour (BLS OEWS, May ${pay.data_year}). BLS gives no yearly figure for this career.${wider(pay.match, pay.bls_title)}`;
  }
  return "Pay isn't in my data for this career.";
}
function outlookText(p: CareerProfile): string {
  if (p.outlook?.pct_change == null) return "The job outlook isn't in my data for this career.";
  const openings = p.outlook.annual_openings != null ? `, with ${count(p.outlook.annual_openings)} openings a year` : "";
  return `Employment is projected to change ${p.outlook.pct_change}%${openings} (BLS Employment Projections ${p.outlook.period}).${wider(p.outlook.match, p.outlook.bls_title)}`;
}

/** UC-1 shortlist cards. `profiles` adds pay with its source, year and "wider group" note. */
export function fitCards(matches: InterestMatch[], profiles: CareerProfile[], a: FitAnswers): CareerCard[] {
  return matches.map((m) => {
    const p = profiles.find((x) => x.onet_soc_code === m.onet_soc_code);
    const zone = jobZoneLabel(m.job_zone, m.job_zone_name);
    const details = [{ label: "Why it fits", text: `${whyItFits(m, a).replace(/^./, (c) => c.toUpperCase())}.` }];
    if (zone) details.push({ label: "Training", text: `${zone}.` });
    if (p) details.push({ label: "Pay", text: payText(p) });
    return { code: m.onet_soc_code, title: m.title, summary: oneLine(m.description), details };
  });
}

/** UC-3 related-career cards: the skills that carry over and the 1-3 biggest gaps (from O*NET, ranked in A3). */
export function relatedCards(related: RelatedCareer[], startTitle: string): CareerCard[] {
  return related.map((r) => {
    const details = [
      {
        label: "Shared",
        text: `${r.shared_count} of its ${r.needed_count} important skills and knowledge areas are also typical for ${startTitle}.`,
      },
    ];
    if (r.shared_skills.length) details.push({ label: "Skills that carry over", text: `${r.shared_skills.slice(0, 5).join(", ")}.` });
    details.push({ label: "Skills to build", text: r.gaps.length ? `${r.gaps.slice(0, 3).join(", ")}.` : "None listed." });
    return { code: r.onet_soc_code, title: r.title, summary: null, details };
  });
}

/** The cards event: the browser shows the cards, with tick boxes for "Build my plan" (ADR-0016). */
export const cardsEvent = (careers: CareerCard[], answers: FitAnswers | null, pastCode: string | null): ChatEvent => ({
  type: "cards",
  careers,
  answers,
  past_code: pastCode,
});

/**
 * UC-2 "Explore a career": the sections under the short answer. Each shows 5 items, then
 * "Show more" (UC-2 acceptance criterion). Empty sections are left out.
 */
export function exploreSections(p: CareerProfile): Section[] {
  const z = p.job_zone;
  const education = [
    z ? `Job Zone ${z.zone === 2 ? "1-2" : z.zone}: ${z.name.replace(/^Job Zone [^:]+:\s*/, "")}.` : null,
    z?.education ?? null,
    z?.experience ?? null,
    z?.job_training ?? null,
    // Preeti's decision (B1): a breakdown with a hidden level is never shown in part. Its fixed
    // message is already in the notice box under the answer, so it isn't repeated here (ADR-0017).
    ...(p.education_incomplete ? [] : p.education.map((e) => `${e.level}: ${e.percent}% of current workers.`)),
  ].filter((s): s is string => Boolean(s));

  return [
    { title: "What you'd do", items: p.tasks },
    { title: "Skills", items: p.skills },
    { title: "Knowledge", items: p.knowledge },
    { title: "Education and training", items: education },
    { title: "Pay and outlook", items: [payText(p), outlookText(p)] },
    { title: "Careers like this", items: p.related.map((r) => `${r.title} (${r.onet_soc_code})`) },
  ].filter((s) => s.items.length > 0);
}
