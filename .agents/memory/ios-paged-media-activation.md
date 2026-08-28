---
name: iOS paged media activation
description: Reliable active-page tracking for swipeable media players on iOS.
---

For horizontally paged media, determine the active item from the settled content offset divided by page width. Do not assume the first entry in a viewability callback is the page visible to the user.

**Why:** On iOS, the viewability array can retain the previous page first after a swipe. Playback logic then keeps the visible video inactive even though the swipe completed.

**How to apply:** Use the final paging scroll event to calculate and clamp the index whenever active state controls playback, resource ownership, or other page-specific behavior.