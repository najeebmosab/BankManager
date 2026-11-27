# ADR-004 — Independent Rebuild History

- **Status:** APPROVED
- **Related requirements:** NFR-REPO-01

## Context
Legacy history tracks an environment file with credentials and thousands of dependency files. The legacy project must be preserved.

## Decision
- Preserve the original clone and branches unchanged, with local annotated tags `legacy/v1-master` and `legacy/v1-refactor`.
- Initialize a new, empty repository with `git init`, with `rebuild/v2` as its first (unborn) branch.
- Configure the same GitHub repository as `origin` **without fetching**.
- Copy no legacy file and import no legacy object.

## Alternatives considered
An orphan branch inside a clone of the legacy repository (would carry historical secret objects); branching from `master`; history rewrite; archives or bundles (would copy secrets).

## Rationale
Gives the approved orphan-style independent ancestry without duplicating sensitive objects.

## Consequences
- The two histories share no ancestor; do not merge them.
- Legacy tags exist only in the original clone, which must be kept.
- **Do not run an unrestricted `git fetch`, `git pull`, or `git remote update` in this repository:** it would import the legacy objects. If a fetch is needed after publication is approved, restrict it to `rebuild/*` and narrow the fetch refspec first.
- This does not remove the exposure on GitHub; remediation is separate and outstanding.
- Publication needs explicit approval. Whether `rebuild/v2` later becomes the default branch is undecided.
