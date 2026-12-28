# Changelog

Changes to each plugin, newest first. Stash shows the installed and available version of each plugin under **Settings → Plugins**. Older history for mcMetadata and Tag Manager is in their READMEs.

## Missing Scenes

### 1.7.0
- New **Include sub-studios** and **Include sub-tags** checkboxes beside **Favorite Studios** and **Favorite Tags**, on performer, studio and tag pages and on the Browse page. With one on, the filter also matches the sub-studios or sub-tags of your favorites, at every level, so you only need to favorite the parent. Each works only with its favorites filter and is off by default.
- On the Browse page, sub-studios and sub-tags count toward the **Favorite Limit**, after your favorites. When the limit leaves some out, the page says so.

### 1.6.0
- A scene that Whisparr has but doesn't monitor (as when Whisparr imports a performer's whole scene list) no longer shows a disabled **Waiting** button. It shows **Monitor**, or **Monitor + Search** when **Search on Add** is on, which monitors the scene in Whisparr and searches for it. **Waiting** now means monitored and not grabbed yet. **Add to Whisparr** on a scene that is already in Whisparr also monitors it.
- The **Missing Scenes** button shows on performer, studio and tag pages with themes that redraw the page header, such as Sticky. It sits in the name row beside Stash's icons rather than inside them. A button left over from another page is removed when you navigate.

### 1.5.2
- Scene card actions wrap inside the card, so **Add to Whisparr** stays visible and clickable on scenes with several site links or a long site URL.

### 1.5.1
- Bulk scene edits are faster. The scene update hook answers an update that didn't change stash IDs (adding scenes to a group, setting tags or ratings) before loading the plugin or asking Stash for its settings. Stash waits for the hook on every scene before an update returns.

### 1.5.0
- Stash-box and ThePornDB failures and rate limits now show as errors or partial results with **Retry from here**, and a search that stops at the 50-page limit offers **Load More**. Missing Scenes no longer says you have everything when a request failed or stopped early, even before any missing scene turned up.
- The scene index is kept in Stash's config dir (`plugin_data/missingScenes/`), so it survives plugin updates.
- ThePornDB responses are parsed tolerantly, and browsing several favorites merges up to 10 requests. Excluded tags are not applied to ThePornDB.
- Whisparr: v3 only, and only for StashDB scenes (other boxes show a hint instead of the Add button). The URL accepts `host:port` and a URL Base. New **Test Whisparr Connection** task, clearer errors, and a banner when Whisparr can't be read. Auto-cleanup never deletes an entry that is downloading or whose ID doesn't match. **Search on Add** is off by default.
- New Trending sort (it only includes scenes with activity in the last 7 days) and site links on scene cards.
- New fingerprint index: the **Build Fingerprint Index** task and button count untagged or other-box scenes matched by phash, oshash or md5 as owned. The **Ignore Fingerprint Matches** setting turns this off.
- The scan path must be inside a Stash library, and can hold several `;`-separated paths.

### 1.4.1
- Certificates are now verified for StashDB, ThePornDB and other stash-boxes, and for Whisparr. A new **Whisparr: Skip TLS Verification** setting covers an HTTPS Whisparr with a self-signed certificate.
- The stats bar escapes performer, studio and stash-box names.

## Scene Matcher

### 1.2.0
- Searches the stash-box selected in the Tagger, then the `stashBoxEndpoint` setting, then the first configured box. The Match button names the box, shows only for scenes not linked to it, and is hidden when the Tagger's source is a scraper.
- Two phases: quick text searches (the cleaned title, then the studio and performer names), then a deep search by linked performers (all of them first, then any) and studio.
- Scoring uses the cleaned title, a date bonus (the scene's date, then a date in the filename) and the duration. The new `maxResults` setting (default 50) and page caps limit the deep search, and a cut list is reported.
- Bad API keys name the box and point to Settings > Metadata Providers. Rate limits honour `Retry-After`, partial results are shown, and a 120 second timeout offers Retry.
- Every setting the plugin reads is now declared in the manifest. Local scene IDs are cached for 5 minutes in `<Stash config dir>/plugin_data/sceneMatcher/`.
- Select fills the row's search box and runs the Tagger search. Partial stash-box dates show as `2024` or `May 2024`.

### 1.1.1
- Certificates are now verified for stash-box requests.

## Performer Image Search

### 1.6.0
- New **Set as Performer Image…**: use any image already in Stash as a performer's image. Select one image in any image list (the Images page, or a gallery, performer, studio or tag's Images tab) and choose it from the **…** menu, or use the button on the image's own page. A dialog compares the current and new image before anything is replaced. The list menu needs Stash 0.31 or newer.

### 1.5.1
- The **Search Images** button shows with themes that redraw the performer header, such as Sticky. It sits next to the name icons instead of inside them, and moves into the theme's visible panel when the name row is hidden.
- Moving from one performer to another replaces the button, so it always searches the performer on screen.

### 1.5.0
- **DuckDuckGo is now off by default, even if you never changed the toggle.** It often rate-limits searches. Turn on **Enable DuckDuckGo Images** in the plugin settings to use it again.
- Each source shows a status chip in the modal: ok, empty, partial, error, blocked or timeout. Hover a chip to see the error. Sources have a 25 second limit and load gallery pages in parallel.
- FreeOnes returns full-size images instead of square crops. EliteBabes returns only the gallery's own photos. JavDatabase returns only the performer's own images, without similar-idol thumbnails or sponsored ads.
- DuckDuckGo retries once when blocked, then reports that it is rate-limited.
- The layout filter uses real image sizes. Portrait is below 0.9, Square is 0.9 to 1.1 and Landscape is above 1.1. Images of unknown size pass every filter.
- Preview: arrow keys and Escape no longer trigger Stash's hotkeys. If the full image fails, the thumbnail shows with a notice, and Confirm is disabled when neither loads.
- Editing the query box changes only DuckDuckGo results. Site sources search by the performer's name.

### 1.4.1
- Only images hosted by the source that found them can be set as a performer image. DuckDuckGo results must be on a public host.

## Tag Manager

### 0.7.1
- The Fuzzy Match Threshold and Tags Per Page descriptions explain why Stash shows 0 before you first open Tag Manager (the plugin uses 80 and 25 until then) and what an explicit 0 means.

### 0.7.0
- Python 3.9+ with no required packages. `thefuzz` is optional. `stashapp-tools` is no longer used (fixes #129).
- A full StashDB tag fetch takes about 5 seconds instead of 30-40+. Stash-box errors show in the UI, and a rejected API key (HTTP 401/403) says so. Requests send a `User-Agent`, which fixes HTTP 403 from ThePornDB and JAVStash. ThePornDB tag fetches now get every tag instead of the first 100.
- Caches and sync history moved to `<Stash config dir>/plugin_data/tagManager/`, so plugin updates no longer wipe them. The old `cache/` folder can be deleted.
- Scene Tag Sync uses every linked stash-box that has an API key, keeps tags added during a long sync, and doesn't add back tags you removed. New "Reset Scene Tag Sync History" task. The first live sync after upgrading can re-add tags you removed before 0.7.0 one last time.
- Blacklist: `/regex/flags` syntax, `,` and `;` separators, a Blacklist editor on the Match tab, and it now applies to searches, Import All and sync.
- Accept/Apply: saved category mappings are pre-selected, and `Create "<category>"` now really creates the parent. Category mappings are stored per stash-box.
- Merging tags asks for confirmation. On Stash 0.31+ the merge is one transaction. Parents and children carry over, plus the parent picked in the dialog.
- Import shows progress and can be cancelled. The conflicts dialog re-checks rows after each action.
- Tag Hierarchy, navigation under a sub-path and numeric settings fixes.

### 0.6.1
- The stash-box URL and API key are looked up in Stash's configuration rather than taken from the browser. An endpoint Stash doesn't have is rejected.
- Only the plugin's `assets/` folder is served to the browser.

## mcMetadata

### 1.7.0
- Plex mode is now checked against a live Plex Media Server (1.43.6). Plex's NFO agent ignores `<tag>`, so in Plex mode each Stash tag is also written as a `<genre>`. Add `tag` to **NFO Exclude Fields** to keep them out.
- Plex refuses to load actor images from private addresses, so Plex mode leaves the actor thumb out, with one warning per run, unless the Stash address in the performer image URLs is public.
- The Plex setup notes say the **Plex NFO Movie** agent only appears on a signed-in server (restart Plex if it's missing) and list what Plex imports. Plex does not import ratings, `<tag>` or collections.

### 1.6.2
- The scene update hook skips an update that changes only fields mcMetadata never reads, such as groups, galleries, custom fields and play history. It exits before loading anything. Stash runs the hook on every scene before the update returns, so adding 2,866 scenes to a group used to take about 17 minutes. Stash versions that don't report the changed fields process every update as before.

### 1.6.1
- Two files of one scene that resolve to the same name now get the numbered suffix even when one of them stays where it is (it's already in the base path and **Skip Files Already in Path** is on). Before, the other file was skipped as "destination already exists" and left where it was, outside the base path, as with a native 1080p original and a 1080p re-render of it.

### 1.6.0
- Renames are safer. Names are sanitized, capped at 255 bytes each, and can't escape the base path, which must be inside a Stash library. **Max Filepath Length** is clamped to 40-800 and trims tags, then whole performer names, only when a path is too long. A destination that's already taken is never overwritten: the move is skipped with a warning, and two files of one scene get a numbered suffix such as ` (2)`. Case-only renames work on case-insensitive file systems.
- Subtitles, funscripts and other sidecar files now move with the video. The new **Move Sidecar Files** setting is on by default.
- Bulk runs no longer skip scenes, and the hook ignores mcMetadata's own "mark organized" update.
- NFO files are always valid XML. **NFO Exclude Fields** also accepts `thumb`, `poster`, `actor` and `tag`. New settings: **NFO File Name**, **Poster File Name**, **Backdrop File Name** and **NFO Rating Field**. NFOs now include `<director>` and stash-box `<uniqueid>` entries.
- New Plex mode for Plex Media Server 1.43.1+. It follows Plex's documented format and hasn't been checked against a live Plex yet.
- Jellyfin folder-per-movie names work, and updating a performer re-exports that performer's image.
- Bad settings fall back to defaults with a warning. An invalid **Organized Condition** now processes no scenes until you fix it.
- The log file appends and rotates at 5 MB. Image downloads use your Stash login, skip default performer images, and refuse redirects. Saved images are readable by other users, such as a media server (they were saved as owner-only).

## Studio Manager

### 0.1.1
- Studios in an existing parent cycle are no longer hidden. The smallest id of each cycle is shown at the top level with the rest beneath it, each marked "cycle", with a warning above the tree. A parent whose chain runs into a cycle is refused.
- Removing one pending change keeps the others, and Cancel no longer refetches. Stats and the context menu reflect pending changes, and a moved studio's ancestors are expanded.
- Saves lock editing while running, remove parents first and then set new parents shallowest first, and refuse cycles before any request. Failed changes stay pending with the error on the row, and the toast reads "N saved, M failed". A failed reload keeps pending changes.
- The studio link, context menu View/Edit and the toolbar button navigate inside Stash, including under a sub-path. Leaving with unsaved changes asks first, the browser warns before a reload, and pending changes are restored when you return.
- Only Delete removes a parent (not Backspace), and no shortcuts fire while you type. Event listeners no longer pile up, and there is no page-wide MutationObserver.
- The Stash floor is v0.30.

## Repository

- Tests run on every pull request, and a publish only happens after they pass.
- Plugin zips contain only runtime files and are reproducible. A commit that only changes tests no longer offers an update.
