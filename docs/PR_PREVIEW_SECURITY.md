# PR preview security

PR builds run with a read-only token, no Cloudflare secrets, and no persisted checkout credentials. A default-branch workflow validates the source run, repository, open PR, current head SHA, and named artifact before deploying static files on a fresh runner. Artifact code, npm settings, and Wrangler configuration are never executed by the deployment job. The selective MT wrapper, where required, comes from the immutable trusted workflow revision.

Public HTTP and browser checks run against the deployed URL on separate runners with read-only repository access and no Cloudflare credentials. Existing browser checks and their evidence uploads are retained. A separate trusted job reports their result on the PR commit. Preview configuration changes take effect after merge into the default branch. Cleanup uses the trusted base workflow and never checks out PR content. Cloudflare secrets must remain scoped to the least privileges required; repository writers can change workflows, so this separation does not replace branch protection or review.

No Codex Security scan or paid scanning workflow is introduced.

## Public browser checks

The header check verifies the language switch followed by Help, their localized names and tooltips, 44 × 44 px targets, a 20 px Help icon and an 8 px gap on narrow screens or coarse pointers (16 px otherwise). It also verifies that Escape closes Help and restores keyboard focus.

The trusted read-only check compares the served HTML with the SHA-256 of the uploaded document. Chromium, Firefox and WebKit use fresh profiles at 320, 390 and 1360 px to check Japanese and English, opening and closing Help, horizontal overflow, browser errors and unexpected network requests. See **PR preview browser tests** on the PR head commit and the linked Actions run. Failed browser cases save available screenshots for seven days. Trusted workflow changes apply to subsequent PRs after landing on the default branch.

## Close and retry

A same-repository PR closure triggers **PR preview closed** without credentials or checkout. **Cleanup PR preview** runs from the default branch. It verifies the PR, repository, base branch and head or merge commit, waits for the per-PR deployment queue, then checks the PR again before deleting only its preview. For an earlier missed event, select **Cleanup PR preview → Run workflow** on main and enter the closed PR number. Allow time for the original URL to return HTTP 404.
