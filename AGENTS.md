# Delivery workflow

- Work on a dedicated feature branch. Preserve existing work and history.
- At the end of each phase, run the applicable tests, including the Python and browser suites for application changes. Report failures or unavailable checks.
- Before publishing, review the complete branch diff for secrets, personal data, local databases and uploaded images. Keep these out of commits and PR descriptions.
- After successful verification, create focused commits, push the feature branch and open or update its pull request against main. Report the branch, test results and PR link.
- Never push directly to main. Merge only with the owner's explicit approval for that merge. Do not enable auto-merge.
