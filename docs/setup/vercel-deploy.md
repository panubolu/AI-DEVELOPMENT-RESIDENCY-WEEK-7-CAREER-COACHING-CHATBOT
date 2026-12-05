# Deploy to Vercel as a private site (G1, ADR-0015)

Preeti does every step here in her own Vercel account; Claude never signs in or changes settings. About 20 minutes. Order matters: **lock the site before the first deploy finishes**, and add the rate limit **before** inviting testers.

## 1. Create the project

1. In Vercel, choose **Add New… → Project**, and import the GitHub repository `AI-DEVELOPMENT-RESIDENCY-WEEK-7-CAREER-COACHING-CHATBOT`.
2. **Framework:** Next.js (detected). **Root Directory:** leave it as the repository root. Keep the default build settings.
3. Open **Environment Variables** before choosing Deploy, and add these four for **Production** and **Preview**. Copy each value from your own `.env.local` (open it in your editor; don't screenshot it or paste it into a chat):

   | Name | Note |
   |---|---|
   | `OPENROUTER_API_KEY` | Tick **Sensitive**, so it can't be read back later |
   | `AI_MODEL` | `anthropic/claude-haiku-5.5` |
   | `SUPABASE_URL` | Your project's https address |
   | `SUPABASE_PUBLISHABLE_KEY` | The `sb_publishable_…` key only |

   **Never** add `DATABASE_URL`, `DATABASE_CA_CERT` or any `service_role` / secret key. They are only for loading data from your computer. No name may start with `NEXT_PUBLIC_`.
4. Choose **Deploy**.

**Supabase was created through the Vercel Marketplace.** If the project's **Storage** tab shows the Supabase database connected to this project, Vercel may have added its own variables (for example `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `POSTGRES_URL…`). Delete those from this project: the app never uses them, and a service-role key would bypass the database's read-only rules.

## 2. Lock every address (Preeti's choice)

1. **Settings → Deployment Protection → Vercel Authentication:** on, and set to **All Deployments** (not "Standard Protection", which leaves the main address public).
2. Save, then check it: open the main `…vercel.app` address in a **private/incognito window**. You should see Vercel's sign-in page, not the app. Do the same with a preview address.

## 3. Add the rate limit

Follow [vercel-rate-limit.md](vercel-rate-limit.md) (10 chat requests per IP per 10 minutes). Run its 11-request check before anyone else uses the site.

## 4. Share with testers

Hobby allows **one shareable link in total** for people without a Vercel account.

1. Open the production deployment, choose **Share**, and set it to **Anyone with the link**. Copy the link.
2. Check it in a private window: the app should open without a sign-in.
3. Give the link only to the testers (P1, P2…). After the test, turn it off: **Share → Only people with access**. All links are listed under **Deployment Protection → Access**.
4. After a new deployment, open the link again to check it still shows the latest version.

## 5. Check the live site

- In Chrome, run one journey end to end, including **Copy plan** (paste into a blank document: the careers and sources should be there).
- DevTools → **Network**, open the page request: the response has `Content-Security-Policy`, `Strict-Transport-Security` and the other headers from `lib/security-headers.ts`. DevTools → **Console** shows no "Refused to…" messages.
- Lighthouse (mobile) and axe, on the shared link.

Vercel's own toolbar on preview pages is blocked by the CSP. That is expected and doesn't affect the app.
