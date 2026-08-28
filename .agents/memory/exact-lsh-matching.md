---
name: Exact LSH matching
description: Correctness and performance constraints for exact Hamming-radius candidate indexing.
---

An LSH optimization for fixed-width perceptual hashes must use only non-empty bands and must account for differences inside every band. Exact recall requires probing nearby band values, not only exact band collisions.

**Why:** An empty remainder band silently puts every item in one bucket and restores quadratic work. Exact-only band lookup can also miss valid threshold-boundary pairs, while probing too broadly can cost more than direct comparison.

**How to apply:** Partition every hash bit into non-empty bands, derive the probe radius from the requested Hamming threshold, verify candidates with exact distance, and switch to direct comparison when the probe space becomes broad.