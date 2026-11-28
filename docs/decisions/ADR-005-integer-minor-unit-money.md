# ADR-005 — Integer Minor-Unit Monetary Storage

- **Status:** APPROVED
- **Related requirements:** NFR-DATA-01; BR-FIN-01, BR-LIM-01, BR-LIM-02, BR-LIM-03

## Context
Legacy balances are floating-point numbers, and amounts travel as strings.

## Decision
ILS only. Integer agorot everywhere (storage, API, arithmetic). Transaction 1 to 100,000,000; balance 0 to 1,000,000,000. Aggregates are verified as safe integers. Input parsing uses strings, not floating-point math.

## Alternatives considered
Floating point; `Decimal128`; a decimal library; `BigInt` in the API.

## Rationale
The limits keep every stored value far inside the safe-integer range (and inside 32 bits), so plain integers are exact and simple.

## Consequences
Every boundary must reject non-integers. Raising limits or adding currencies requires a new decision. Stage 02 stores money as BSON int64, read and written as `bigint` and converted to a safe-integer `number` at one boundary (`shared/money.ts`). Database validators enforce the type and the limits.
