---
name: Expo Launch dependency installs
description: How to interpret Expo Launch prebuild errors when the Expo module disappears remotely.
---

Treat “Cannot determine the project's Expo SDK version because the module expo is not installed” as a possible downstream dependency-install failure, not automatically as a missing manifest dependency. Check that the lockfile does not contain workspace-only registry URLs.

**Why:** A Launch build reached prebuild without Expo because its lockfile referenced an internal package registry that was reachable in the workspace but not from Expo's macOS builder. The populated workspace hid the problem.

**How to apply:** Verify every lockfile package URL is portable, then reproduce Launch from a clean source copy with no node_modules. Install from the public registry, confirm Expo resolves locally, and run the exact logged prebuild command.