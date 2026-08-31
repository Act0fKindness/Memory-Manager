---
name: Expo Launch dependency installs
description: How to interpret Expo Launch prebuild errors when the Expo module disappears remotely.
---

Treat “Cannot determine the project's Expo SDK version because the module expo is not installed” as a possible downstream dependency-install failure, not automatically as a missing manifest dependency.

**Why:** A Launch build reached prebuild without Expo after a transitive package download was blocked by security policy. A clean install exposed the real failure, while the populated workspace continued to work and hid it.

**How to apply:** Reproduce Launch from a clean source copy with no node_modules, run the lockfile install first, verify the local Expo module resolves, and only then run the exact prebuild command from the Launch log.