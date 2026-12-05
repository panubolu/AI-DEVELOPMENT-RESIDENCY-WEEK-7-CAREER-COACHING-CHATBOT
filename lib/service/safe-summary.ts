// The answer used when a model answer fails the grounding check (B2, Preeti's choice),
// or when the model fails or times out but the records are already here (B5, Preeti's choice).
// Written by code straight from the career record, with no AI, so every fact is grounded
// and cited. Pure, so it can be unit-tested with `node --test`.

import type { CareerProfile, RelatedCareer } from "../data/retrieval.ts";
import type { PlanCareer } from "./prompts/plan.ts";

/**
 * Why the summary is shown. "unchecked": the model's answer failed the grounding check or
 * was cut off (B2). "unavailable": the model failed or timed out, so the user can try again (B5).
 */
export type FallbackReason = "unchecked" | "unavailable";

const why = (reason: FallbackReason, what = "answer") =>
  reason === "unavailable" ? `I couldn't write a full ${what} just now` : `I couldn't fully check a longer ${what} against my data`;
const tryAgain = (reason: FallbackReason, what = "answer") =>
  reason === "unavailable" ? ` You can try again for a full ${what}.` : "";

/** Safe summary for "Use my experience" / "Careers like this". */
export function experienceSafeSummary(start: CareerProfile, related: RelatedCareer[], reason: FallbackReason = "unchecked"): string {
  const c = `(${start.onet_soc_code})`;
  const lines = [
    `${why(reason)}, so here are careers related to ${start.title} ${c}, straight from my records.${tryAgain(reason)}`,
    "",
  ];
  for (const r of related) {
    const carry = r.shared_skills.length ? `skills that carry over: ${r.shared_skills.join(", ")}` : "no shared skills listed";
    const gaps = r.gaps.length ? `; skills to build: ${r.gaps.slice(0, 3).join(", ")}` : "";
    lines.push(`- **${r.title}** (${r.onet_soc_code}): ${carry}${gaps}.`);
  }
  lines.push("", "Sources:", `${start.title}, ${start.onet_soc_code}`, ...related.map((r) => `${r.title}, ${r.onet_soc_code}`));
  return lines.join("\n");
}

/** Safe summary for "Build my plan": the same facts the model was given, laid out by code. */
export function planSafeSummary(careers: PlanCareer[], past: CareerProfile | null, reason: FallbackReason = "unchecked"): string {
  const lines = [`${why(reason, "plan")}, so here is your plan straight from my records.${tryAgain(reason, "plan")}`, ""];
  for (const { profile: p, comparison: cmp, whyItFits, nextStepIdeas } of careers) {
    const c = `(${p.onet_soc_code})`;
    lines.push(`**${p.title} ${c}**`, `- **Why it fits:** ${whyItFits.join(" ")} ${c}`);
    if (cmp && past) {
      const carry = cmp.shared_skills.length ? cmp.shared_skills.join(", ") : "none listed";
      lines.push(`- **Skills:** typical for ${past.title} and used here: ${carry}. To build: ${cmp.gaps.slice(0, 3).join(", ") || "none listed"}. ${c}`);
    } else if (p.skills.length) {
      lines.push(`- **Skills this career uses:** ${p.skills.slice(0, 5).join(", ")} ${c}`);
    }
    if (p.job_zone?.education) lines.push(`- **Education and training (Job Zone ${p.job_zone.zone === 2 ? "1-2" : p.job_zone.zone}):** ${p.job_zone.education} ${c}`);
    lines.push(payLine(p), outlookLine(p));
    lines.push(`- **Next steps:** ${nextStepIdeas.slice(0, 3).join(" ")}`, "");
  }
  lines.push("Sources:", ...careers.map(({ profile: p }) => `${p.title}, ${p.onet_soc_code}`));
  return lines.join("\n");
}

const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
const count = (n: number) => n.toLocaleString("en-US");

export function safeSummary(p: CareerProfile, reason: FallbackReason = "unchecked"): string {
  const c = `(${p.onet_soc_code})`;
  const lines = [
    `${why(reason)}, so here are the facts about ${p.title} straight from my records ${c}.${tryAgain(reason)}`,
    "",
    `- **What it is:** ${p.description} ${c}`,
  ];
  if (p.tasks.length) lines.push(`- **Main tasks:** ${p.tasks.slice(0, 3).join(" ")} ${c}`);
  if (p.skills.length) lines.push(`- **Main skills:** ${p.skills.slice(0, 5).join(", ")} ${c}`);
  if (p.job_zone?.education) lines.push(`- **Getting started (Job Zone ${p.job_zone.zone}):** ${p.job_zone.education} ${c}`);
  lines.push(payLine(p), outlookLine(p));
  lines.push("", "Sources:", `${p.title}, ${p.onet_soc_code}`);
  return lines.join("\n");
}

function payLine(p: CareerProfile): string {
  const c = `(${p.onet_soc_code})`;
  if (p.pay?.median_annual == null) return `- **Pay:** Pay isn't in my data for this career. ${c}`;
  const wider = p.pay.match === "wider_group" ? ` These figures are for the wider BLS group "${p.pay.bls_title}".` : "";
  return `- **Pay:** median ${usd(p.pay.median_annual)} a year (BLS OEWS, May ${p.pay.data_year}).${wider} ${c}`;
}

function outlookLine(p: CareerProfile): string {
  const c = `(${p.onet_soc_code})`;
  if (p.outlook?.pct_change == null) return `- **Outlook:** The job outlook isn't in my data for this career. ${c}`;
  const openings = p.outlook.annual_openings != null ? `, with about ${count(p.outlook.annual_openings)} openings a year` : "";
  const wider = p.outlook.match === "wider_group" ? ` These figures are for the wider BLS group "${p.outlook.bls_title}".` : "";
  return `- **Outlook:** employment is projected to change ${p.outlook.pct_change}%${openings} (BLS Employment Projections ${p.outlook.period}).${wider} ${c}`;
}
