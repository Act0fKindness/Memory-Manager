---
name: iOS paged media activation
description: Reliable active-page tracking for swipeable media players on iOS.
---

For horizontally paged media, determine the active item continuously from content offset divided by page width. Do not assume the first entry in a viewability callback is visible, and do not rely only on momentum-end events.

**Why:** On iOS, the viewability array can retain the previous page first after a swipe, while slow drags may settle without a reliable momentum-end callback. Playback logic can then keep the visible video inactive.

**How to apply:** Calculate, round, and clamp the index from throttled scroll offsets whenever active state controls playback, resource ownership, or other page-specific behavior.