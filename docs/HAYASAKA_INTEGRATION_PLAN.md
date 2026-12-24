# Hayasaka feature integration plan for MCM

Target branch: `integration/hayasaka-saavn-catalog`

## Non-negotiable product constraints

- MCM remains the Android application, its navigation system, visual language, player UI, themes, and local-library experience.
- Do not port Hayasaka's web UI, CSS, layout, branding, or player visuals.
- Add Hayasaka's online catalogue as a separate source inside MCM's existing navigation and component system.
- Preserve MCM's existing local playback engine, queue, MediaSession/background service, widgets, playlists, metadata model, and scanner.
- Use the same API base configured by Hayasaka: `NEXT_PUBLIC_SAAVN_API`, documented as `https://saavn.dev` (a self-hostable JioSaavn API implementation). Do not silently switch providers.
- No credentials, private endpoints, DRM circumvention, access-control bypass, or attempts to defeat provider restrictions.
- Offline downloads must only be enabled for audio the user is authorized to download. API availability of a stream URL is not proof of download rights. The implementation must respect the API/provider terms and rights-holder restrictions.

## Hayasaka feature inventory and MCM integration mapping

| Hayasaka capability | Evidence in Hayasaka source | MCM integration target | Acceptance criteria |
|---|---|---|---|
| Home/discovery modules and language-filtered feed | `homePageData(language)` calls `/api/modules`; language selector supports English, Hindi, Punjabi, Haryanvi, Rajasthani, Tamil, Telugu, Odia | New Online/Discover screen using MCM's existing lists, cards, theme, and navigation components | Feed loads by selected languages; empty/error/loading states; pagination or refresh where supported |
| Search catalogue | `getSearchedData(query)` calls `/api/search?query=` | Extend search with an Online scope/category while retaining existing local search | Search songs, albums, artists, playlists; debounce, cancellation, pagination, robust query encoding |
| Song details and streaming | `getSongData(id)` calls `/api/songs/{id}`; web player selects available downloadUrl quality | Online track model + adapter into existing playback queue/player | Play from online catalogue using MCM player and system media controls; do not replace local playback |
| Album browsing | `getAlbumData(id)` calls `/api/albums?id=` | Online album detail screen using MCM presentation components | Album metadata, artwork, track list, play-all and add-to-queue |
| Playlist browsing | `getplaylistData(id)` calls `/api/playlists?id={id}&limit=50` | Online playlist detail screen | Track listing, play-all, pagination/continuation if API exposes it |
| Artist profile | `getArtistData(id)` calls `/api/artists?id=` | Online artist detail screen | Artist metadata/artwork and discography sections |
| Artist songs | `getArtistSongs(id,page)` calls `/api/artists/{id}/songs?page=` | Artist detail screen paginated list | Load-more without duplicate tracks |
| Artist albums | `getArtistAlbums(id,page)` calls `/api/artists/{id}/albums?page=` | Artist detail screen paginated album list | Load-more without duplicate albums |
| Similar/recommended tracks and auto-add | `getRecommendedSongs(artistId,songId)` calls `/api/songs/{songId}/suggestions`; player slice supports auto-add | Online recommendation provider for MCM queue's existing auto-continue behavior | Suggestions append safely; no duplicate current/queued items; fallback if API fails |
| Lyrics | Hayasaka calls LRCLIB `/api/get` and `/api/search`; player has synced/plain lyric modes | MCM's existing lyric provider system and lyric cache | Reuse MCM lyric display/sync; implement LRCLIB as a provider with matching and attribution |
| Single-track download | Hayasaka Downloader selects one of 12/48/96/160/320 kbps URL entries, fetches audio, tags metadata, embeds cover art and optionally lyrics | Native download manager and MCM download library | Permission-aware download of authorized content only; quality selection where available; progress, cancel, retry, integrity check; metadata/artwork/lyrics stored |
| Bulk album/playlist download | `BulkDownloadButton` downloads each song sequentially and packages a ZIP in browser | Native batch download queue, not ZIP export by default | Queue all eligible tracks; per-track and overall progress; pause/cancel/retry; partial failures reported; storage checked |
| Download settings | Hayasaka Redux settings include default quality, lyrics mode, separate LRC | MCM settings screens and persistent preferences | Persist user quality and lyric sidecar choices; defaults safe and transparent |
| Favorites | Hayasaka favourite endpoints and signed-in user DB | Map online track IDs to MCM favorites/collections without corrupting local track rows | Add/remove online favorites and persist locally; clearly distinguish remote IDs from local file URIs |
| User playlists | Hayasaka MongoDB/NextAuth account endpoints create/manage playlists | MCM native playlists and SQLite persistence | Local playlists can contain online catalog references; stable IDs; backup/restore compatibility |
| Listen Again/history | Hayasaka web history | MCM listening insights/history | Online plays enter history with source metadata; existing local stats remain intact |
| Account/authentication | NextAuth, MongoDB, email reset/signup, Google auth in web repo | Not ported by default; MCM is local-first | Avoid importing web-only auth/backend requirements; only add cloud account sync if separately specified |
| PWA/media session | Web app uses browser Media Session/PWA | Already covered natively by MCM playback stack | Online tracks use the same native session, notification, lock-screen and background playback path |

## API contract to preserve

Base URL comes from the same Hayasaka setting, with default `https://saavn.dev`:
- `GET /api/modules?language=<comma-separated-language-list>`
- `GET /api/search?query=<encoded-query>`
- `GET /api/songs/{id}`
- `GET /api/songs/{id}/suggestions`
- `GET /api/albums?id={id}`
- `GET /api/playlists?id={id}&limit=50`
- `GET /api/artists?id={id}`
- `GET /api/artists/{id}/songs?page={page}`
- `GET /api/artists/{id}/albums?page={page}`

Lyrics provider:
- LRCLIB `GET /api/get` with track_name, artist_name, album_name, duration where available.
- Fallback LRCLIB `GET /api/search` with track_name/artist_name or query.

All network calls need timeouts, cancellation, bounded retries, response validation, URL encoding, and explicit handling for rate limits/offline state. API response types must be normalized at the network boundary rather than leaking raw Hayasaka JSON through MCM's local database.

## Architecture

1. Add a dedicated online-catalogue data layer under `mobile/src/data/online/` (API client, validated DTOs, normalized domain types, React Query hooks).
2. Keep remote catalogue records separate from MCM's local `tracks` table. A Saavn track ID must never be mistaken for a local filesystem URI or local scanner ID.
3. Add online screens through the existing React Navigation stack, using existing MCM components, typography, colors, sheets, list virtualization, and tablet layout rules.
4. Add a playback adapter that converts a validated online track into an ephemeral queue item accepted by the existing playback engine. Local track behavior must remain unchanged.
5. Add persistent download records and a native-compatible download pipeline. Downloads must be saved to an app-managed/shared media location that MCM can enumerate and play after restart; a browser-style blob or temporary cache is insufficient.
6. Store metadata, artwork, optional lyric text/LRC, selected quality, source ID, and completion state. Avoid duplicate downloads and handle interrupted transfers.
7. Route online favorites/playlists through MCM's existing local playlist concepts using a distinct remote reference type, without inserting fake local file paths.
8. Add tests for API parsing, pagination, offline playback, interrupted downloads, duplicate IDs, and existing local-library regressions.

## Licensing and rights review

- Hayasaka declares MIT in its repository.
- MCM declares AGPL-3.0. A combined distributed derivative must be reviewed and distributed in compliance with MCM's AGPL obligations; retain notices and provide corresponding source as required.
- The JioSaavn API implementation is a separate project/service. Its availability does not grant music download rights. Do not implement download of tracks unless the source and user are authorized to make offline copies. If that authorization cannot be established, keep the download pipeline limited to user-owned/licensed audio and do not expose a misleading download button for restricted streams.

## Guardrails before implementation

- Do not replace MCM's player, local scanner, database identity, navigation shell, theme system, or native playback service.
- Do not embed the Hayasaka website in a WebView as a substitute for integration.
- Do not copy Hayasaka's visual design; use MCM UI only.
- Do not change application identity to impersonate another organization. The release applicationId is set to the owner-selected `com.harryputtr.hayasakaxmcm`; the internal Android namespace remains MCM's existing `com.cyanchill.missingcore.music`.
- Keep all work on this feature branch until builds and regression tests pass. Do not merge to `dev` automatically.

## Status

- [x] Repository and branch baseline inspected.
- [x] Hayasaka API routes and web download implementation inventoried.
- [x] MCM architecture, local track model, search, navigation, playback, and Android build configuration inspected at a high level.
- [ ] Full call-site and data-shape audit.
- [ ] Implement API client and online catalogue screens.
- [ ] Implement online playback adapter.
- [ ] Implement authorized offline download flow.
- [ ] Tests, lint, typecheck, Android build, and device verification.


## Implementation progress (2026-12-24)

- [x] Created isolated branch `integration/hayasaka-saavn-catalog`; `dev` remains unchanged.
- [x] Set the Android release application ID and app URI scheme to `com.harryputtr.hayasakaxmcm` in Gradle, Expo config, and the Android manifest.
- [x] Added a typed Saavn catalogue API client at `mobile/src/data/saavn/api.ts` for modules, search, song, suggestions, album, playlist, and artist metadata endpoints, with HTTPS enforcement, request timeouts, caller cancellation, and response-envelope unwrapping.
- [x] Matched the initial DTO shapes to the response structures consumed by Hayasaka's current search, album, playlist, artist, and home screens.
- [x] Configured a universal release APK output so the workflow can publish one directly installable APK rather than only ABI-split APKs.
- [ ] Add the catalogue screens using existing MCM components.
- [ ] Adapt online tracks to MCM's playback engine without inserting remote URLs into the local-file scanner database.
- [ ] Implement persistent downloads only through an authorized offline-download source; a public stream URL alone is not download permission.
- [ ] Add tests, run typecheck/lint, and build a release APK.

A source audit caught and corrected an API-envelope issue: Hayasaka reads the payload's `data` field, while the first native client version returned the outer envelope. The current client unwraps that field. The current implementation remains a foundation, not a completed app integration or APK. No catalogue UI, remote playback adapter, lyric integration, persistent download manager, or online-playlist/favorites support has been implemented yet. The existing MCM visual design and local playback/database code have not been replaced.
