# Stage 03B — dependency report

Approval: owner, 2026-11-29 (nine proposed packages, plus TanStack Table moved forward from Stage 05).

Policy applied: official npm registry only; exact versions; newest stable release at least 14 days old (cut-off 2026-11-15); no `--force` or `--legacy-peer-deps`; no global installation.

**The closure added, removed, or upgraded no dependency.** At approval (2026-11-29) the owner instructed to keep Motion and the existing approved dependencies.

## 1. Added direct dependencies

| Package | Version | Where | Licence | Published | Purpose |
|---|---|---|---|---|---|
| `radix-ui` | 1.8.1 | client | MIT | 2026-10-12 | Accessible primitives |
| `lucide-react` | 1.73.0 | client | ISC | 2026-11-14 | Icons |
| `motion` | 14.14.0 | client | MIT | 2026-11-13 | Page transition and reduced-motion handling |
| `@fontsource-variable/inter` | 5.3.0 | client | OFL-1.1 | 2026-07-19 | Self-hosted Inter |
| `class-variance-authority` | 0.7.1 | client | Apache-2.0 | 2024-11-26 | Component variants |
| `react-hook-form` | 7.92.0 | client | MIT | 2026-11-11 | Form state |
| `@hookform/resolvers` | 5.9.2 | client | MIT | 2026-10-17 | Zod resolver |
| `@tanstack/react-table` | 9.3.1 | client | MIT | 2026-10-12 | Table model |
| `axe-core` | 4.14.0 | root, development | MPL-2.0 | 2026-10-05 | Accessibility rules in tests |
| `@axe-core/playwright` | 4.14.0 | root, development | MPL-2.0 | 2026-10-15 | axe in Playwright |

## 2. Compatibility

| Requirement | Result |
|---|---|
| React 19.3.1 | Within every declared React peer range |
| Node.js 24.8.0 | No `engines` mismatch among added packages (strictest: `@axe-core/playwright` needs 22.12 or later; TanStack Table 20 or later) |
| Zod 4.6.7 and React Hook Form 7.92.0 | Within `@hookform/resolvers` peer ranges; its other validator peers are optional and not installed |
| Build and test tools | No change to existing direct versions |

shadcn/ui is not a package here: components are owned source in `client/src/components/ui/` built on Radix. Radix Toast was used; Sonner was not added.

## 3. Lockfile

93 entries added, none removed; 3 existing packages moved from development to production (`fast-deep-equal`, `require-from-string`, `tslib`). Licences of the added entries: MIT 87, MPL-2.0 2, OFL-1.1 1, Apache-2.0 1, BSD-3-Clause 1, ISC 1.

- `@tanstack/react-store` and `@tanstack/store` are held at 0.11.2 so that no package younger than the cut-off is installed. **The hold is in the lockfile only**; regenerating it would pick newer releases up.
- Optional entries `ajv` 8.20.0, `json-schema-traverse` 1.0.0, and `fast-uri` 3.1.9 are recorded as optional peers and are not used.

MPL-2.0 applies to the two testing packages only; they are not shipped. The Inter font licence allows bundling. This is a record, not legal advice.

## 4. Security (final code, 2026-11-29)

| Check | Result |
|---|---|
| `npm audit` and `--omit=dev` | 0 vulnerabilities |
| `npm audit signatures` | 497 verified signatures, 211 attestations |
| `npm ls --all` | PASS |
| `npm ci` | PASS at installation; not re-run in the closure |

An audit lists known advisories only.

## 5. Node.js risk and Stage 04 readiness

Node.js 24.8.0 has known advisories. Its temporary use is an owner decision; **the risk is open** ([closure report §5](STAGE_01_CLOSURE_REPORT.md#5-nodejs-security-assessment)). Recommendation: before Stage 04 starts authentication work, approve the isolated project runtime (24.22.3 was the recommendation of [§6](STAGE_01_CLOSURE_REPORT.md#6-project-isolated-runtime-recommendation); confirm the then-current 24.x release), without changing the global installation.

## 6. Bundle size

[Bundle analysis](STAGE_03B_BUNDLE_ANALYSIS.md): initial JavaScript 610,655 bytes (195,779 gzip), no size warning.
