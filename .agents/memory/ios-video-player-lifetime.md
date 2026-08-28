---
name: iOS video player lifetime
description: Resource-safe native video playback across long swipe sessions.
---

Use one persistent native video player for the lifetime of a swipeable gallery and replace its source as the active video changes.

**Why:** Creating a player per rendered page can work initially but exhaust native decoder/player resources after repeated swipes because disposal lags behind virtualization.

**How to apply:** Keep the player above virtualized page cells, render only its view on the active page, and resolve/replace the source with cancellation protection when the active asset changes.

Do not call native player methods from React effect unmount cleanup. Expo may dispose the native shared object before cleanup runs, causing a `NativeSharedObjectNotFoundException`; mark asynchronous work cancelled and let the hook own disposal.