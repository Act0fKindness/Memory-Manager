# Storage Cleaner

A mobile app built with Expo that allows users to browse their device's photo/video library, view storage usage for each item, and delete selected media to free up space.

## Architecture

- **Frontend**: Expo (React Native) with Expo Router for file-based routing
- **Backend**: Express server (port 5000) - serves landing page and API endpoints
- **State Management**: Local state with useState (no server-side data needed)
- **Media Access**: expo-media-library for device photo/video access

## Key Dependencies

- expo-media-library - Access device photo/video library
- expo-image - Efficient image rendering
- expo-haptics - Haptic feedback on interactions
- @expo-google-fonts/inter - Custom font
- @tanstack/react-query - Query client (available but not primary for this app)

## App Structure

```
app/
  _layout.tsx       - Root layout with font loading, providers
  index.tsx         - Main gallery screen (single screen app)

components/
  FilterBar.tsx     - Photo/Video/All filter tabs
  MediaThumbnail.tsx - Individual media item with size overlay
  PermissionScreen.tsx - Permission request UI
  SelectionBar.tsx  - Bottom bar for delete/select actions
  StorageSummary.tsx - Storage usage summary card

lib/
  media.ts          - Media library utilities (fetch, delete, format)
  query-client.ts   - React Query client config

constants/
  colors.ts         - Dark theme color palette
```

## Features

- Request media library permission with proper denied/settings flow
- Grid gallery of all photos and videos from device
- File size displayed on each thumbnail
- Video duration badge on video items
- Filter by all/photos/videos
- Storage summary with total size, photo count, video count
- Long-press to enter multi-select mode
- Select/deselect individual items or select all
- Delete selected items with confirmation
- Pull-to-refresh to reload library
- Infinite scroll pagination

## Theme

Dark navy theme with teal (#00C9A7) primary and coral (#FF6B6B) accent colors.
