# Data load scripts

These scripts load the knowledge base into Supabase. Run them **from your own computer only**, never in Vercel or CI (ADR-0006). The live app can only **read** these tables.

## `load-onet.mjs`: O*NET 31.0

It does three things:
1. Creates the tables, indexes and read-only security rules from `supabase/migrations/`. It's safe to run again.
2. Loads all O*NET 31.0 occupations, job titles, tasks, skills, knowledge, abilities, work activities, interests, work context, education and related occupations, in one transaction (all or nothing).
3. Checks that the number of rows in the database matches the number read from the files.

### One-time setup

1. **Create the Supabase project** (Supabase dashboard → **New project**):
   - Name: `week7-career-chatbot`.
   - Database password: let Supabase **generate** a strong one, and keep it in a password manager.
   - Region: the one closest to you.
2. **Copy the connection string:** in the project, click **Connect** (top of the page) → **Direct** → Method **Session pooler** → copy the URI. It looks like `postgresql://postgres.<project>:[YOUR-PASSWORD]@aws-....pooler.supabase.com:5432/postgres`. Don't use the "Direct connection" string (`db.<project>.supabase.co`): it needs IPv6, which most home networks don't have.
3. **Add it to `.env.local`** in the repo root, replacing `[YOUR-PASSWORD]` with the database password:
   ```
   DATABASE_URL=postgresql://postgres.<project>:<password>@<host>:5432/postgres
   ```
   Don't paste it into chat, Notion or any other file. `.gitignore` already excludes `.env.local`.
4. **Optional, recommended: verify the server's certificate.** Project Settings → Database → **SSL configuration** → **Download certificate**. Save it somewhere outside the repo, and add `DATABASE_CA_CERT=C:\path\to\prod-ca-2021.crt` to `.env.local`.
5. **Download the O*NET data:** from https://www.onetcenter.org/database.html, get **O*NET 31.0, Text** (`db_31_0_text.zip`) and unzip it into `data/raw/` in this repo (Git ignores that folder).

### Run

```powershell
node scripts/load-onet.mjs "data\raw\db_31_0_text"
```

The script prints a table of row counts, with OK or MISMATCH for each table. If anything fails, the whole load is rolled back and the database is left as it was.

### Afterwards

- In the Supabase dashboard, open **Advisors → Security Advisor** and check that it shows no RLS warnings for these tables.
- You can remove `DATABASE_URL` from `.env.local` until the next load, or reset the database password if you prefer. The app itself never uses it.

## `load-bls.mjs`: BLS pay and outlook

Run it **after** `load-onet.mjs` (and again whenever you reload O*NET, because that clears the links).

It loads the fields chosen in decision OD-3:
- **Pay** from BLS OEWS national estimates: median yearly pay, the 10th–90th percentile range, and median hourly pay.
- **Outlook** from BLS Employment Projections: projected % change and average job openings per year.
- **A link for every O*NET career** (`occupation_bls`): `exact` when BLS reports that 6-digit SOC code, `wider_group` when BLS only reports the broad group, and no code when BLS has nothing (for example, military jobs). The app must label shared or wider-group figures with the BLS title and say "not in data" when there is no code.

### Download (by hand: bls.gov blocks automated downloads)

1. https://www.bls.gov/oes/special-requests/oesm25nat.zip, then unzip it.
2. https://www.bls.gov/emp/ind-occ-matrix/occupation.xlsx

Put both in `data/raw/bls/` (Git ignores it). The script finds `national_M####_dl.xlsx` and `occupation.xlsx` in any subfolder.

### Run

```powershell
node scripts/load-bls.mjs "data\raw\bls" --dry-run
node scripts/load-bls.mjs "data\raw\bls"
```

BLS marks missing values with `*`, `#` or `—`; the loader stores them as empty (unknown), never as 0.

## Attribution

Pay and outlook: U.S. Bureau of Labor Statistics, Occupational Employment and Wage Statistics (May 2025) and Employment Projections (2025–35). BLS data are in the public domain.

This includes information from the O*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O*NET® is a trademark of USDOL/ETA.
