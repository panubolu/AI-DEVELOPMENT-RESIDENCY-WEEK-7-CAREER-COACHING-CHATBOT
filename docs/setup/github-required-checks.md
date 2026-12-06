# Require the CI check before merging (ADR-0018)

Do this once, **after** the CI pull request is merged. GitHub can only offer a check it has already seen run.

1. On GitHub, open the repository and click **Settings** (top bar, right).
2. In the left menu, under **Code and automation**, click **Rules**, then **Rulesets**.
3. Click the **protect main** ruleset.
4. Scroll to **Branch rules** and tick **Require status checks to pass**.
5. Click **Add checks**, type `Lint`, and choose **Lint, types, tests, build, audit** (source: GitHub Actions).
6. Leave **Require branches to be up to date before merging** unticked. It would force an extra update step on every pull request.
7. Scroll down and click **Save changes**.

## Check that it works

On the next pull request, the merge box says **"Required"** next to the check. While the check runs, or if it fails, the green **Merge pull request** button is not available.

The ruleset's admin bypass still lets you merge in an emergency. Don't use it for normal work: a red check means something is broken.
