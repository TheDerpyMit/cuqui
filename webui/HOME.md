# Cuqui new tab

Open **Customize** to enter edit mode. The handle moves a widget, the bottom corners resize it, and the settings button or a right-click opens its inspector. Hide the inspector to reach widgets under it. **Done** returns to normal browsing. Changes save as you go. **Save a copy** before experimenting. **Manage layouts** contains import, export, reset and deletion. The last layout can be reset but cannot be deleted.

A Space pin selects a layout by ID. Two Spaces can share edits to one layout. To edit independently, pin the current layout and then save a copy while pinned. Search uses the browser's navigation path and bang completion. Shortcut widgets share the existing browser shortcut list. Removing a shortcut widget preserves that list. Add **Quotes** from the widget picker for a random quotation from bundled public-domain works on each new tab. Use the refresh button to see another quote. It works offline and sends no requests.

## Implementation and attribution

This is part of the existing WebUI. The setup theme and shader flow through App and StartPage. No extension manifest, host permissions, extension storage, remote scripts or separate onboarding are shipped.

The upstream source is [Torii 0.12.4 at 55b4fcea](https://github.com/dvmnum/torii/tree/55b4fcea04b1d5436c442145fc0b223b202e3339). Keep both MIT notices in public/home-licenses.txt when redistributing. Review licensing before updating upstream.

| Upstream path under plitka | Cuqui adaptation under src/home |
| --- | --- |
| js/lib/gridstack-all.js and css/gridstack.min.css | gridstack.js and gridstack.css. GridStack 14.0.0 with the UMD wrapper replaced by an ES module export and source map reference removed. EditGrid loads it on demand. |
| js/app.js | model.ts ports bucket selection, geometry, widget defaults, validation and position commits. EditGrid connects the grid events. profile.ts adapts shrinkImage for local raster blobs with alpha. |
| js/widgets.js and js/widgets-more.js | Widgets.tsx ports the analog face, calendar-day streak logic, timer phase and deadline model to React. Cuqui owns the UI, navigation and data access. |
| js/store.js and extension APIs | Replaced by profile IndexedDB transactions, BroadcastChannel and a narrow Gecko bridge. Cuqui's weather components provide cached Open-Meteo forecasts. |

The default layout flows at the original width and spacing until its geometry or widget set changes. Edited layouts have 24 columns, or eight below 700 pixels. Medium and large screens can keep separate positions. Heights use 36 pixel rows. Narrow layouts stack automatically until edited. Both placement modes use per-widget minimum sizes, including padding and shortcut rows. Older undersized geometries are fitted into the current canvas when rendered. Notes and growing lists can still scroll when their content exceeds the available space. The grid engine is absent from normal viewing.

## Profile and privacy boundaries

- The version 1 record lives at home:profile in the existing cuqui.start-wallpapers database. Media blobs have separate home:media: keys. Shared images are retained until the last reference is removed. The former theme wallpaper keys remain readable.
- Existing visibility, compact tiles, wordmark color, theme character, legacy slots and weather preferences seed the preset. Legacy slot sizes are approximate. Layouts save on the first edit. A stale writer is stopped by a transaction revision check. Copy unsaved text before reloading after a conflict.
- The profile supports 16 layouts with up to 48 widgets each. Imported JSON adds a layout after validation. It cannot select profile media, configure a city, start a timer or provide executable markup. Exports include personal notes, tasks and habit records. Only share them after review.
- The bridge reads a folder at a time (up to 250 entries), 24 history results or 24 recently closed HTTP(S) tabs. It rechecks a closed ID before restoring it. Private contexts skip layout reads and writes and cannot access these bridge methods. Weather requests run after city selection or migration of a previously configured city.
- The profile is local. A new tab in another profile will need its own photos and city selection after import.

## Verification

Run from the repository root with Node 24 and the WebUI dependencies installed.

```sh
npm --prefix webui ci
npm --prefix webui run build
node --test webui/tests/home.mjs gecko/scripts/test_media_protection.mjs
```

Run the existing Gecko smoke suite on a built browser. Its wallpaper check waits for the real editor and resize handles, uploads a file, opens a second tab and checks the wordmark and theme restoration. Also check actual Places folder navigation, history ordering, closed-tab restoration, a private window, simultaneous changes in two windows, restored profiles and GPU behavior with animated themes. The Node bridge tests use fixtures.

## Free placement

Turn on **Free placement** in Customize to move and resize widgets without a fixed grid. Nearby edges and centers snap with visible guides. Hold Shift while dragging to bypass guides. Drag the top handle to move a widget or its lower-right corner to resize. Focus either handle and press an arrow key for five pixels, or Shift and an arrow key for a one-pixel adjustment. Moving a widget brings it to the front. **Find a widget** selects an obscured widget for editing.

Ctrl-click widgets (Cmd-click on macOS) to add or remove them from a selection. Drag a selected move handle to move the group. Appearance changes apply only the adjusted setting to all selected widgets. Choose **All widgets** to clear the selection.

Open the Cuqui widget settings to replace the logo image or change its text. Clear the text to restore Cuqui. The font picker includes locally bundled fonts and system fonts.

The toggle is saved per layout. Grid and free placement keep separate geometry for the same widgets. Turning the switch off restores grid placement. Turning it on again restores the free positions. Horizontal coordinates scale with the available width. Narrow windows start with a stacked layout and remember their own edits.
