---
name: iOS paged media activation
description: Reliable active-page tracking for swipeable media players on iOS.
---

For horizontally paged media, determine the active item from content offset divided by page width at both drag end and momentum end. Do not assume the first entry in a viewability callback is visible.

**Why:** On iOS, the viewability array can retain the previous page first after a swipe, while slow drags may settle without a momentum-end callback. Updating continuously during animation can also churn native players before paging settles.

**How to apply:** Calculate, round, and clamp the index from both drag-end and momentum-end offsets whenever active state controls playback, resource ownership, or other page-specific behavior.

The user confirmed per-page players with off-screen clipping produced stable expected swipe playback. Keep cloud-backed asset resolution gated to the active page so opening older media does not prepare several neighboring videos at once.