# ADR-012 — Premium Hybrid Design System

- **Status:** APPROVED (accessible color variants PROPOSED, OI-17)
- **Related requirements:** NFR-UX-01, NFR-A11Y-01

## Context
A premium fintech look with enterprise usability and WCAG 2.2 AA is required.

## Decision
"Midnight Indigo" tokens, Inter, a dark sidebar with light content, shadcn/ui and Radix primitives restyled, Modal First, and restrained motion honoring reduced-motion. See the [design system](../specifications/04_DESIGN_SYSTEM.md).

## Alternatives considered
Unmodified component-library defaults; a Bootstrap-style template; a custom UI framework.

## Rationale
Accessible primitives with an own visual layer give quality at reasonable cost. The visual design is recorded in [`docs/design/`](../design/README.md) and approved by the owner before final UI implementation (Stage 03).

## Consequences
Several approved colors fail contrast as normal text, so darker text variants are needed.
