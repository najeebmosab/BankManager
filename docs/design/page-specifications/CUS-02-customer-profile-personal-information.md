# CUS-02 — Customer profile: personal information

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Customers |
| Kind | page |
| Route or entry point | /customers/:id |
| Opens over | — |
| Required permissions | `customers.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-CUS-01, BR-CUS-04, BR-CUS-05, BR-RBAC-08, BR-AUD-05 |
| API contracts | API-10 |
| Prototype | [open](../prototype/app.html#/CUS-02) |

## Purpose and entry

Read one customer record in full and start changes to it.

Entry: A row of the customer list, an account holder link, or the other profile tabs.

## Page anatomy

- Back link and page header: name, number, status, actions
- Status banner for suspended or inactive customers
- Section tabs
- Personal information card
- Record card

## Visual hierarchy

Name and status, then the status banner, then personal information.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Header and actions, tabs, then the section content. |
| Tablet (768–1023px) | Actions wrap under the name; tabs wrap if needed. |
| Mobile (below 768px) | Actions fill the width; tabs wrap to two lines; tables become record lists. |
| Wide and UltraWide (1920px and above) | Content keeps a readable width and does not stretch values apart. |

## Components and tokens

- PageHeader
- StatusBadge
- Alert
- Tabs
- Card
- Details
- CopyButton

Catalog sections: [application-shell](../component-catalog/application-shell.md), [data-display](../component-catalog/data-display.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Customer (detail form): all fields including full nationalId, dateOfBirth, and address

## User actions

- Edit — customers.update — opens CUS-D2
- Suspend or Deactivate (active customer) — customers.manageStatus — opens CUS-D3 or D5
- Reactivate (suspended or inactive customer) — customers.manageStatus — opens CUS-D4
- Copy national ID or customer number — customers.view — copies to the clipboard

## Validation

No input is accepted.

## Interaction

- A tab is present only when the role holds all its permissions; a hidden section sends no request
- Focus moves to the page heading on entry

## States

| State | Behaviour |
|---|---|
| `default` | Active customer with all permitted tabs |
| `suspended` | Warning banner; only Reactivate is offered and deactivation is explained |
| `inactive` | Information banner; only Reactivate is offered |
| `long-content` | Very long name wraps without horizontal scrolling |
| `loading` | Detail skeleton |
| `error` | Request failed; retry and request ID |
| `not-found` | CUSTOMER_NOT_FOUND with a link back to the list |

Success: Not applicable: read-only. Dialog successes refresh the record.

## Accessibility

- Tabs are links in a labelled navigation with aria-current
- Copy buttons have explicit names

## Visual references

- Wireframes: [desktop wireframe](../wireframes/CUS-02-customer-profile-personal-information-desktop.svg), [mobile wireframe](../wireframes/CUS-02-customer-profile-personal-information-mobile.svg)
- High fidelity: [default-1440](../screenshots/CUS-02/default-1440.jpg), [default-390](../screenshots/CUS-02/default-390.jpg), [error-1440](../screenshots/CUS-02/error-1440.jpg), [inactive-1440](../screenshots/CUS-02/inactive-1440.jpg), [loading-1440](../screenshots/CUS-02/loading-1440.jpg), [long-content-1440](../screenshots/CUS-02/long-content-1440.jpg), [not-found-1440](../screenshots/CUS-02/not-found-1440.jpg), [suspended-1440](../screenshots/CUS-02/suspended-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/CUS-02/320x568.jpg), [360x800](../responsive-layouts/captures/CUS-02/360x800.jpg), [375x667](../responsive-layouts/captures/CUS-02/375x667.jpg), [390x844](../responsive-layouts/captures/CUS-02/390x844.jpg), [414x896](../responsive-layouts/captures/CUS-02/414x896.jpg), [430x932](../responsive-layouts/captures/CUS-02/430x932.jpg), [480x854](../responsive-layouts/captures/CUS-02/480x854.jpg), [600x960](../responsive-layouts/captures/CUS-02/600x960.jpg), [640x900](../responsive-layouts/captures/CUS-02/640x900.jpg), [768x1024](../responsive-layouts/captures/CUS-02/768x1024.jpg), [820x1180](../responsive-layouts/captures/CUS-02/820x1180.jpg), [1024x768](../responsive-layouts/captures/CUS-02/1024x768.jpg), [1280x720](../responsive-layouts/captures/CUS-02/1280x720.jpg), [1366x768](../responsive-layouts/captures/CUS-02/1366x768.jpg), [1440x900](../responsive-layouts/captures/CUS-02/1440x900.jpg), [1536x864](../responsive-layouts/captures/CUS-02/1536x864.jpg), [1920x1080](../responsive-layouts/captures/CUS-02/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/CUS-02/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/CUS-02/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/CUS-02/3840x2160.jpg)

## Implementation acceptance criteria

- The full national ID appears only here and in the edit dialog
- Offered status actions match the allowed transitions of the current status
- Only permitted tabs are rendered
- A 50 plus 50 character name wraps at 320 px
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
