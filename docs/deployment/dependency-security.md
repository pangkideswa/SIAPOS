# Dependency Security Follow-up

## Audit snapshot

`npm audit` was run on 2026-12-12. Compatible updates were applied without
`--force`, and the unused `@vercel/blob` dependency was removed. The remaining
report contains 13 advisories: 6 high and 7 moderate, with no critical findings.

| Dependency | Reachability and mitigation | Follow-up |
| --- | --- | --- |
| `xlsx@0.18.5` | Direct runtime dependency used to parse student imports. The upload now accepts only `.xlsx` files up to 5 MB, checks the ZIP signature, and limits parsing to 5,000 rows. These bounds reduce exposure but do not eliminate the reported parser issues; npm reports no fixed version. | Replace or otherwise eliminate the vulnerable parser before enabling untrusted spreadsheet imports broadly. Review by 2027-01-12. |
| `zod@3.25.76` | Direct runtime validator used across API routes. The reported fix requires a major-version migration; newly added import paths cap file size and array length. | Plan and test a Zod 4 migration across API and form schemas. Review by 2027-01-12. |
| `next` / nested `postcss` | Next.js is a production dependency; npm reports a moderate Next.js finding and high findings in its nested PostCSS version. The recommended Next.js fix crosses the current major version. | Evaluate the supported patched Next.js line and test the upgrade in staging; do not force a major upgrade. Review by 2027-01-12. |
| `prisma` / `effect` | The high finding is in the Prisma CLI/config dependency tree. npm's proposed fix downgrades Prisma from 7 to 6, which is not an acceptable automatic change. | Reassess when Prisma publishes a compatible fix; keep the CLI out of runtime images. Review by 2027-01-12. |
| Google API transitive packages (`gaxios`, `glob`, `minimatch`, `rimraf`) | Moderate advisories remain in the dependency tree after compatible updates. | Re-run the npm audit and update when compatible upstream versions are available. Review by 2027-01-12. |

Do not treat this snapshot as a passing release audit. Re-run `npm audit` before
release and close or explicitly re-approve the reachable high-severity findings.
