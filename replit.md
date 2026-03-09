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
- expo-av - Video playback (more stable than expo-video for local ph:// URIs in Expo Go)
- expo-haptics - Haptic feedback on interactions
- @expo-google-fonts/inter - Custom font
- @tanstack/react-query - Query client (available but not primary for this app)

## App Structure

```
app/
  _layout.tsx       - Root layout with font loading, providers
  index.tsx         - Main gallery screen with loading overlay

components/
  MediaViewer.tsx   - Full-screen media preview with swipe navigation, video playback
  MediaThumbnail.tsx - Individual media item with size overlay
  PermissionScreen.tsx - Permission request UI
  SelectionBar.tsx  - Bottom bar for delete/select actions
  SortBar.tsx       - Sort options (size, date, name)
  StorageSummary.tsx - Storage summary with integrated filter tabs (All/Photos/Videos)

lib/
  media.ts          - Media library utilities (fetch, delete, format, estimateFileSize)
  query-client.ts   - React Query client config

constants/
  colors.ts         - Dark theme color palette
```

## Features

- Request media library permission with proper denied/settings flow
- Grid gallery of all photos and videos from device
- File size estimated from resolution/bitrate (no slow getAssetInfoAsync calls)
- Video duration badge on video items
- Filter by All/Photos/Videos (integrated into StorageSummary)
- Sort by size, date, or name
- Storage summary with total size, photo count, video count
- Long-press to enter multi-select mode
- Select/deselect individual items or select all
- Delete selected items with confirmation
- Full-screen media preview with horizontal swipe navigation
- Video playback using expo-av with native controls (only active video plays)
- Error boundary around video player to prevent crashes
- Loading overlay while media library loads
- Pull-to-refresh to reload library

## Technical Notes

- expo-video v3 crashes in Expo Go with ph:// URIs — use expo-av instead
- estimateFileSize() in lib/media.ts avoids slow getAssetInfoAsync enrichment
- Only the currently visible video in MediaViewer renders a player (others show placeholder)
- VideoErrorBoundary catches native crashes from problematic videos

## Theme

Dark navy theme with teal (#00C9A7) primary and coral (#FF6B6B) accent colors.
