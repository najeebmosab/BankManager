# Financial and audit

## Steps

Details, Review, Result; ordered list; current step `aria-current="step"`; completed steps show a check. Not navigation.

## ReviewSummary

| Aspect | Specification |
|---|---|
| Anatomy | Amount block (operation, 36px amount, currency in words), single-column details |
| Tokens | `primary-soft`, `primary-soft-border`, `font-size-4xl` |
| States | review, sending, unknown |
| Accessibility | Reading order: amount, operation, accounts, description |
| Do not | Show a predicted balance; abbreviate; animate |
| Implementation | Shared by the three operations, recovery, and receipt |

## ChangeDiff

Table of field, before, after. Before and after are tinted and headed in words. Redacted fields read "Changed — value not recorded". Money values are formatted; lists are listed. Never shows raw secrets (BR-AUD-03). The exact shape of `changes` is an assumption to confirm with the Stage 04 audit writer.

## SubjectSummary

Sunken block with record name, identifiers, and status at the top of confirmations.
