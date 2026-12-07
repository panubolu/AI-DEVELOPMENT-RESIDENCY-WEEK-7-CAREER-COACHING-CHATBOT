// Builds the "sources" event from the records in code, so the list shown to the user is
// always exactly what the answer was given (not what the model says it used).
// Pure: only a type import, so it can be unit-tested with `node --test`.

import type { CareerProfile, RelatedCareer } from "../data/retrieval.ts";
import { onetUrl } from "../onet.ts";
import type { ChatEvent, Source } from "./events.ts";
import { EDUCATION_INCOMPLETE_MESSAGE } from "./prompts/explore.ts";

/** Fixed messages about gaps in this career's data, sent by code so the wording is exact. */
export function careerNotices(p: CareerProfile): ChatEvent[] {
  return p.education_incomplete ? [{ type: "notice", message: EDUCATION_INCOMPLETE_MESSAGE }] : [];
}

export const onetSource = (title: string, code: string): Source => ({
  publisher: "O*NET 31.0",
  label: `${title} (${code})`,
  url: onetUrl(code) ?? undefined,
});

// The BLS data tables the pay and outlook figures come from. Stable dataset pages, not one page
// per occupation: BLS has no page for some of the wider groups we use, so a guessed address could break.
export const BLS_OEWS_URL = "https://www.bls.gov/oes/tables.htm";
export const BLS_EP_URL = "https://www.bls.gov/emp/tables/emp-by-detailed-occupation.htm";

/** "Use my experience": the starting career and every related career in the record. */
export function experienceSources(start: CareerProfile, related: RelatedCareer[]): Source[] {
  return [onetSource(start.title, start.onet_soc_code), ...related.map((r) => onetSource(r.title, r.onet_soc_code))];
}

/** The BLS pay table behind a career's pay figure, or null when pay isn't in the record. */
export function paySource(p: CareerProfile): Source | null {
  if (!p.pay) return null;
  return {
    publisher: `BLS OEWS, May ${p.pay.data_year}`,
    label: `${p.pay.bls_title} (${p.pay.bls_code})`,
    note: p.pay.match === "wider_group" ? "Pay is for a wider BLS group." : undefined,
    url: BLS_OEWS_URL,
  };
}

/** "Find careers that fit me": each shortlisted career, then the BLS pay rows its card quotes (ADR-0017). */
export function fitSources(matches: { title: string; onet_soc_code: string }[], profiles: CareerProfile[]): Source[] {
  const pay = matches
    .map((m) => profiles.find((p) => p.onet_soc_code === m.onet_soc_code))
    .filter((p): p is CareerProfile => p?.pay?.median_annual != null || p?.pay?.median_hourly != null)
    .map((p) => paySource(p)!)
    // Two careers can share one wider BLS group: list that row once.
    .filter((s, i, all) => all.findIndex((x) => x.label === s.label) === i);
  return [...matches.map((m) => onetSource(m.title, m.onet_soc_code)), ...pay];
}

export function careerSources(p: CareerProfile): Source[] {
  const sources: Source[] = [onetSource(p.title, p.onet_soc_code)];
  const pay = paySource(p);
  if (pay) sources.push(pay);
  if (p.outlook) {
    sources.push({
      publisher: `BLS Employment Projections ${p.outlook.period}`,
      label: `${p.outlook.bls_title} (${p.outlook.bls_code})`,
      note: p.outlook.match === "wider_group" ? "Outlook is for a wider BLS group." : undefined,
      url: BLS_EP_URL,
    });
  }
  return sources;
}
