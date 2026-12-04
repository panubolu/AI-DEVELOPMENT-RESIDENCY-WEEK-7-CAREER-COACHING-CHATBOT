// Builds the "sources" event from the records in code, so the list shown to the user is
// always exactly what the answer was given (not what the model says it used).
// Pure: only a type import, so it can be unit-tested with `node --test`.

import type { CareerProfile } from "../data/retrieval.ts";
import type { ChatEvent, Source } from "./events.ts";
import { EDUCATION_INCOMPLETE_MESSAGE } from "./prompts/explore.ts";

/** Fixed messages about gaps in this career's data, sent by code so the wording is exact. */
export function careerNotices(p: CareerProfile): ChatEvent[] {
  return p.education_incomplete ? [{ type: "notice", message: EDUCATION_INCOMPLETE_MESSAGE }] : [];
}

export function careerSources(p: CareerProfile): Source[] {
  const sources: Source[] = [
    {
      publisher: "O*NET 31.0",
      label: `${p.title} (${p.onet_soc_code})`,
      url: `https://www.onetonline.org/link/summary/${p.onet_soc_code}`,
    },
  ];
  if (p.pay) {
    sources.push({
      publisher: `BLS OEWS, May ${p.pay.data_year}`,
      label: `${p.pay.bls_title} (${p.pay.bls_code})`,
      note: p.pay.match === "wider_group" ? "Pay is for a wider BLS group." : undefined,
    });
  }
  if (p.outlook) {
    sources.push({
      publisher: `BLS Employment Projections ${p.outlook.period}`,
      label: `${p.outlook.bls_title} (${p.outlook.bls_code})`,
      note: p.outlook.match === "wider_group" ? "Outlook is for a wider BLS group." : undefined,
    });
  }
  return sources;
}
