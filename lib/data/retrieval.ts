import "server-only";
import { db } from "./supabase";
import {
  cleanCode,
  cleanCodes,
  cleanInterests,
  cleanJobZones,
  cleanLimit,
  cleanMinPay,
  cleanQuery,
  cleanWorkContext,
  type Interest,
} from "./validate";

// Read-only retrieval for the service layer (backlog A3, ADR-0003).
// Each function validates its input, calls one database function, and returns typed
// records. The service layer passes ONLY these records to the model, and refuses in
// code when they are empty (ADR-0004).

export class RetrievalError extends Error {
  constructor() {
    // Never include database details in the message (OWASP error handling).
    super("Career data is not available right now.");
    this.name = "RetrievalError";
  }
}

export type SearchHit = {
  onet_soc_code: string;
  title: string;
  job_zone: number | null;
  score: number;
  matched_on: "title" | "alternate_title" | "task";
  matched_text: string;
};

export type InterestMatch = {
  onet_soc_code: string;
  title: string;
  description: string;
  job_zone: number | null;
  job_zone_name: string | null;
  interest_score: number;
  context_score: number | null;
  score: number;
  top_interests: Interest[];
  median_annual: number | null;
};

export type RelatedCareer = {
  onet_soc_code: string;
  title: string;
  job_zone: number | null;
  onet_tier: string;
  onet_rank: number;
  shared_count: number;
  needed_count: number;
  coverage: number;
  shared_skills: string[];
  gaps: string[];
};

export type BlsMatch = "exact" | "wider_group";

export type CareerProfile = {
  onet_soc_code: string;
  title: string;
  description: string;
  job_zone: { zone: number; name: string; education: string | null; experience: string | null; job_training: string | null } | null;
  tasks: string[];
  skills: string[];
  knowledge: string[];
  interests: Interest[];
  /** True when O*NET hides at least one education level; `education` is then empty. */
  education_incomplete: boolean;
  education: { level: string; percent: number }[];
  pay: {
    source: "BLS OEWS";
    data_year: number;
    bls_code: string;
    bls_title: string;
    match: BlsMatch;
    median_annual: number | null;
    pct10_annual: number | null;
    pct90_annual: number | null;
    median_hourly: number | null;
  } | null;
  outlook: {
    source: "BLS Employment Projections";
    period: string;
    bls_code: string;
    bls_title: string;
    match: BlsMatch;
    pct_change: number | null;
    annual_openings: number | null;
  } | null;
  related: { onet_soc_code: string; title: string }[];
};

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) {
    // Log the function name and error code only: no user text, no connection details (NFR-P1).
    console.error(`retrieval ${fn} failed`, error.code ?? "unknown");
    throw new RetrievalError();
  }
  return data as T;
}

/** Match everyday job wording ("bank teller", "RN") to O*NET occupations, best first. */
export async function searchOccupations(query: unknown, maxResults?: unknown): Promise<SearchHit[]> {
  const q = cleanQuery(query);
  const n = cleanLimit(maxResults, 5, 20);
  return (await call<SearchHit[]>("search_occupations", { q, max_results: n })) ?? [];
}

/**
 * Typo help (ADR-0021): the O*NET title or alternate title spelled most like the words, or
 * null. Used only when searchOccupations found nothing ("electricain" -> "Electrician").
 */
export async function suggestTitle(query: unknown): Promise<string | null> {
  const q = cleanQuery(query);
  const s = await call<string | null>("suggest_title", { q });
  return typeof s === "string" && s.trim() ? s : null;
}

/**
 * "Find careers that fit me" (UC-1): careers ranked by interests and optional settings,
 * filtered by Job Zones, avoided work context (weekly or more, ADR-0011) and pay.
 */
export async function matchInterests(input: {
  interests: unknown;
  jobZones?: unknown;
  workContext?: unknown;
  avoidContext?: unknown;
  minMedianAnnual?: unknown;
  maxResults?: unknown;
}): Promise<InterestMatch[]> {
  const args = {
    interests: cleanInterests(input.interests),
    job_zones: cleanJobZones(input.jobZones),
    prefer_context: cleanWorkContext(input.workContext),
    avoid_context: cleanWorkContext(input.avoidContext, 10),
    min_median_annual: cleanMinPay(input.minMedianAnnual),
    max_results: cleanLimit(input.maxResults, 10, 25),
  };
  return (await call<InterestMatch[]>("match_interests", args)) ?? [];
}

/** "Use my experience" (UC-3): O*NET related careers ranked by shared skills, with gaps. */
export async function relatedBySkills(code: unknown, maxResults?: unknown): Promise<RelatedCareer[]> {
  const args = { code: cleanCode(code), max_results: cleanLimit(maxResults, 8, 20) };
  return (await call<RelatedCareer[]>("related_by_skills", args)) ?? [];
}

export type SkillComparison = {
  onet_soc_code: string;
  shared_count: number;
  needed_count: number;
  coverage: number;
  shared_skills: string[];
  gaps: string[];
};

/**
 * Records for several careers in one query, in the order given; unknown codes are skipped.
 * "Build my plan" (UC-4) allows 1-3; the shortlist cards (D3) pass `max` 5 for pay.
 */
export async function careerProfiles(codes: unknown, max = 3): Promise<CareerProfile[]> {
  return (await call<CareerProfile[] | null>("career_profiles", { codes: cleanCodes(codes, max) })) ?? [];
}

/** "Build my plan" with a past job: skills typical for the past job that each career also needs, and its gaps. */
export async function compareSkills(pastCode: unknown, codes: unknown): Promise<SkillComparison[]> {
  return (await call<SkillComparison[]>("compare_skills", { past_code: cleanCode(pastCode), codes: cleanCodes(codes) })) ?? [];
}

/** "Explore a career" (UC-2): everything an answer may cite. Null when the code is not in the data. */
export async function careerProfile(code: unknown): Promise<CareerProfile | null> {
  return (await call<CareerProfile | null>("career_profile", { code: cleanCode(code) })) ?? null;
}
