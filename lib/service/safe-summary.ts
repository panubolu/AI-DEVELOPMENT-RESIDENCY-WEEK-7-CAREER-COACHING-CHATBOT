// The answer used when a model answer fails the grounding check (B2, Preeti's choice).
// Written by code straight from the career record, with no AI, so every fact is grounded
// and cited. Pure, so it can be unit-tested with `node --test`.

import type { CareerProfile, RelatedCareer } from "../data/retrieval.ts";

/** Safe summary for "Use my experience" / "Careers like this". */
export function experienceSafeSummary(start: CareerProfile, related: RelatedCareer[]): string {
  const c = `(${start.onet_soc_code})`;
  const lines = [
    `I couldn't fully check a longer answer against my data, so here are careers related to ${start.title} ${c}, straight from my records.`,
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

const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
const count = (n: number) => n.toLocaleString("en-US");

export function safeSummary(p: CareerProfile): string {
  const c = `(${p.onet_soc_code})`;
  const lines = [
    `I couldn't fully check a longer answer against my data, so here are the facts about ${p.title} straight from my records ${c}.`,
    "",
    `- **What it is:** ${p.description} ${c}`,
  ];
  if (p.tasks.length) lines.push(`- **Main tasks:** ${p.tasks.slice(0, 3).join(" ")} ${c}`);
  if (p.skills.length) lines.push(`- **Main skills:** ${p.skills.slice(0, 5).join(", ")} ${c}`);
  if (p.job_zone?.education) lines.push(`- **Getting started (Job Zone ${p.job_zone.zone}):** ${p.job_zone.education} ${c}`);

  if (p.pay?.median_annual != null) {
    const wider = p.pay.match === "wider_group" ? ` These figures are for the wider BLS group "${p.pay.bls_title}".` : "";
    lines.push(`- **Pay:** median ${usd(p.pay.median_annual)} a year (BLS OEWS, May ${p.pay.data_year}).${wider} ${c}`);
  } else {
    lines.push(`- **Pay:** Pay isn't in my data for this career. ${c}`);
  }

  if (p.outlook?.pct_change != null) {
    const openings = p.outlook.annual_openings != null ? `, with about ${count(p.outlook.annual_openings)} openings a year` : "";
    const wider = p.outlook.match === "wider_group" ? ` These figures are for the wider BLS group "${p.outlook.bls_title}".` : "";
    lines.push(
      `- **Outlook:** employment is projected to change ${p.outlook.pct_change}%${openings} (BLS Employment Projections ${p.outlook.period}).${wider} ${c}`
    );
  } else {
    lines.push(`- **Outlook:** The job outlook isn't in my data for this career. ${c}`);
  }

  lines.push("", "Sources:", `${p.title}, ${p.onet_soc_code}`);
  return lines.join("\n");
}
