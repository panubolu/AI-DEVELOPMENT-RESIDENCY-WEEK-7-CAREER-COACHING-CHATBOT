# ADR-0019 · Submission file, dataset delivery and instructor access

**Date:** December 7, 2026 · **Status:** Accepted · **Decided by:** Preeti (backlog G4)

## Context

The homework asks for three deliverables (the dataset files for the agent's brain, the GitHub repository and the live Vercel link), a README that explains setup, and the submission template as a separate file in the repository.

Three facts shaped the choices:
- The O\*NET and BLS files the loaders use are about 72 MB. They are kept out of Git (`data/raw/` is ignored), so the repository stays small.
- The live app is locked with Vercel Authentication on all deployments (ADR-0015). The plain URL shows a login page to anyone without access.
- The repository is public, so anything in it can be read by anyone.

## Decisions

| Question | Options | Choice |
|---|---|---|
| How to hand in the dataset files | GitHub Release zip; commit the files; download links only | **GitHub Release `v1.0` with one zip** (18 files, 9.5 MB): the 15 O\*NET 31.0 text files the loader reads, the 2 BLS files, and a README with sources and attribution |
| Where the submission file goes | `SUBMISSION.md` at the top; `docs/submission.md` | **`SUBMISSION.md` at the top**, next to `README.md` |
| Which documents to list | Repo docs + Notion; repo docs only | **Repo docs + Notion.** Preeti turns on Notion's "Share to web" for the Week 7 page and the backlog board, and pastes the links |
| How the instructor opens the private app | Share link in the email only; unlock the site | **Share link in the email only.** The repository shows the plain URL; the working share link goes only in the email, so it is never in the public repo |

## Consequences

- Preeti publishes the release herself after this change is merged, so the tag points at the final `main`.
- The share link must be checked in a private window before the email is sent. On December 7 the current link opened Vercel's login page, so a fresh, working link is needed before G5 and the submission.
- "What I Did" and "What I Learned" in `SUBMISSION.md` are left empty for Preeti to write in her own words, as the homework requires.
- The dataset files are unchanged copies. Their licences allow sharing them: O\*NET under CC BY 4.0 with attribution, and BLS data in the public domain.
