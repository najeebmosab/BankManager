# Stage 04A — compromised-password blocklist research (S4-9)

> **Historical.** On 2026-11-30 the owner **deferred** S4-9; the recommendation below was not adopted ([final closure](STAGE_04A_FINAL_CLOSURE_REPORT.md)).

Date: 2026-11-30. State of S4-9: **PROPOSED. Nothing was acquired.** The owner excluded downloading the full Have I Been Pwned (HIBP) corpus and authorized limited research and small samples with no user data. This is a technical record, not legal advice.

## 1. What a source must do

NIST SP 800-63B-4 ([§3.1.1.2](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/)): a single-factor password is at least 15 characters; the whole prospective password is compared with a blocklist of commonly used, expected, or compromised values. The same section says the list should be large enough to stop guesses an attacker would reach within the attempt limit, and that excessively large lists add little, because throttling already limits online attacks. So a smaller list can be defensible, but only for the **long** passwords this project accepts.

Owner criteria: verified data licence; meaningful coverage, above all at 15 characters or more; reasonable storage, memory, and download; fully local; versioned and reproducible; documented integrity check; no password, hash, or prefix sent out.

## 2. Candidates

"Long" means 15 or more code points and at most 72 UTF-8 bytes. Counts from plaintext lists were taken in memory; no entry was saved or printed.

| Source | Download | Long entries | Licence | Integrity and version | Verdict |
|---|---|---|---|---|---|
| **A.** HIBP full corpus, local index | About 41 GB Brotli on the wire (81 GB as text); about 14 GB stored (estimate) | All in the corpus | [HIBP terms](https://haveibeenpwned.com/TermsOfUse) cl. 1.3: any lawful purpose | Official source; own manifest | **Excluded by the owner** |
| **B.** [HIBP Bloom filter 5.0.0](https://github.com/mihaifm/HIBPBloomFilter/releases/tag/5.0.0) (community, November 2025) | 3.60 GB in two parts | All of HIBP at that date, as the publisher states; not verified | Data: HIBP cl. 1.3. **The publisher grants no licence on the file** | SHA-256 per part shown by GitHub; release tag (release not immutable) | **Recommended, with a verification gate** |
| C. SecLists `xato-net-10-million-passwords.txt` | 48 MB | About 154,000 (estimate from 16 samples); the 1M cut has 10,908 | Repository MIT; rights in the breach data **not verified** | Git commit pin | Small, licence not verified |
| D. SecLists `Pwdb_top-10000000.txt` | 94 MB | About 118,000 (estimate); the 1M cut has 5,406 | As C; upstream origin not checked | Git commit pin | As C, less coverage |
| E. [Probable-Wordlists](https://github.com/berzerk0/Probable-Wordlists), files in the repository | Under 3 MB each | 2,097 in the 304k file (the 204k length-filtered file has the same count) | CC BY-SA 4.0 on a compilation of other lists; underlying rights not verified; share-alike | Git commit; larger files only by external links | Too little coverage |
| F. UK NCSC 100k; three small SecLists files | Small | 329; 16,008 (measured 2026-11-29) | Not verified; the NCSC page shows "Page removed" | — | Rejected earlier |
| G. [Pre-built top-1M filter](https://github.com/nategraf/hibp-password-filter) (HIBP v7, 2021) | 2.4 MB | Not measured; top-by-prevalence entries are mostly short | No licence | No checksum seen | Rejected: old, narrow |
| H. [Build a filter yourself](https://github.com/oschonrock/hibp) | Needs the full corpus | — | Apache-2.0 tool | — | Excluded with A |
| I. Rules only (S4-10) | None | None | — | — | Fallback only |

Not investigated: commercial services and their offline products (cost and terms).

**Size of the gap (inference, not a measurement):** HIBP hashes do not reveal length. The long share in the samples of C and D was 3.0% and 1.2%. If HIBP, about 2 billion entries by file and response sizes, is similar, it holds tens of millions of long passwords, against about 154,000 in the best small list.

## 3. Comparison with the criteria

| Criterion | B | C | I |
|---|---|---|---|
| Verified data licence | **PARTIAL**: data yes, publisher's file no | Not met | Not applicable |
| Long-password coverage | Broad, frozen at November 2025 | Limited | None |
| Resources | 3.6 GB download and disk; reads about 20 bits per password from disk, no loading into memory | Trivial | None |
| Fully local, nothing sent | Yes | Yes | Yes |
| Versioned, reproducible | Pinned tag, sizes, digests; depends on one publisher keeping the files | Pinned commit | — |
| Integrity | Digest plus the sample test of §4 | Digest | — |

**No candidate meets every criterion.** Strict "verified licence on the artifact" together with broad coverage is met only by building from the full corpus, which is excluded. The owner's requirement of 2026-11-29, "no unresolved licensing", is therefore **not fully met by B**: approving B means accepting that gap explicitly. Asking the publisher to state a licence could close it; that is the owner's step.

## 4. Recommendation: B

Conditions, all required:

1. A separate owner approval of the download (3,598,715,925 bytes).
2. Pinned files:

| File | Bytes | SHA-256 |
|---|---|---|
| `HIBPBloomFilterNov2025.7z.001` | 1,992,294,400 | `7b4b53149193d53d599ee7501b7a533e9a828b840ec4b6d8cf634a88b0753ad6` |
| `HIBPBloomFilterNov2025.7z.002` | 1,606,421,525 | `7dc44d00ad1ed6c8c604dbc728d3c088584402cf8700f0227b8b86cc28630060` |

3. Stored outside the repository; never committed or redistributed.
4. Extraction without installing software: the built-in `tar.exe` lists 7z-capable libraries, but extracting this split archive is NOT_TESTED. Anything else needs approval.
5. A project reader written independently from the format (header: capacity, error rate, bit count, hash count, algorithm; MurmurHash3 over the SHA-1 bytes). The [generator's source](https://github.com/mihaifm/HIBPOfflineCheck) is GPL: its code is not copied. No new dependency is planned.
6. **Verification gate**, before the filter counts:

| Check | Accept |
|---|---|
| Size and SHA-256 of both parts | Exact |
| Header | Design error rate 0.001; capacity of the order of 2 billion |
| Presence: all hashes from at least 20 arbitrary HIBP ranges (about 40,000; under 1 MB; no user data) | At least 90% present, the rest attributed to later additions; the measured rate is recorded. A wrong reader would show about 0.1% |
| False positives: 100,000 random hashes | At most 0.2% |

The thresholds are proposals. The gate shows that the file is broadly HIBP data and that the reader is right. It cannot show that no particular entry was left out.

Behaviour: lookup of the NFC password and its lower-case form only when a password is set, reset, or changed. At the design rate, about **1 in 500** acceptable passwords is refused by chance (two lookups at 0.1%), and up to 1 in 250 at the gate limit; the employee chooses another. Failure handling stays as S4-9 defined it: production refuses to start without a verified filter; a read error answers 503; development and test may select rules-only explicitly; tests use a synthetic filter.

**Statement to use:** "New passwords are screened locally against a November 2025 community-built filter of Have I Been Pwned data. Later breaches are not covered." Never "complete compromised-password screening". Compared with the current corpus, coverage is PARTIAL.

**If B is refused or fails the gate:** rules only, screening recorded as PARTIAL (no breach coverage). C is not recommended while its data rights are unverified; accepting that risk would be an owner decision.

## 5. Open uncertainties

- HIBP cl. 1.3 permits use of the downloadable hash sets, while cl. 2.1.3(c) restricts distributing HIBP data; whether the latter binds a third-party filter is not settled by the text. The project distributes nothing.
- The terms page shows an update of 27 October 2026 and a change summary titled March 2026.
- The publisher's description of the filter content and its error rate for 5.0.0 are not verified (the README figures describe an older release).

## 6. Requests made

Small requests to HIBP (terms, API page, 16 range responses for size measurement), NIST, the GitHub API and raw files (four list files read fully, the largest about 9 MB; 2 MB of samples from each of two larger lists), and web searches. No user data, password, or project detail was sent. The research folder was removed.
