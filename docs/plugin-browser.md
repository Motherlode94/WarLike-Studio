# Plug-in browser (REAPER style)

The insert picker (`dist/plugin-picker.js`) is now a two-pane browser, like REAPER's FX browser.

## Layout

- **Left: tree.** All plug-ins, Favorites, Recent, then **Types** (Saturation, EQ, Delay, Reverb, Dynamics, Modulation, Voice, Channel strip, Synths) and **Collections** (Native Plugins, MOTION, VOCAL, EXO, VOX LAB, CIRCUIT, ALTER, VECTOR, HARDI-MIX-MASTER…). Each node shows its count. Picking a node is exclusive and keeps the existing `#pickerBundle` and favorites controls in sync.
- **Right: list.** One flat list with Name / Type / Collection columns. The description is the row tooltip. The ★ button toggles a favorite.
- **Status line:** the number of plug-ins and the keyboard shortcuts.

## Behaviour

- Search ranks by relevance: names that start with the query, then names that contain it, then names that contain every term, then matches in the description. Ties go A→Z.
- ↑ / ↓ browse the list, Enter inserts the plug-in.
- Inserted plug-ins are remembered in `localStorage` under `warlike.plugin.recent.v1` (16 at most, most recent first). This is a new key and touches no project data. The Recent node lists them in that order.
- Presets mode keeps working as before; the tree filters it too (Recent shows the presets of recent plug-ins), and inserting through a preset also counts as recent.
- On screens ≤ 660 px the tree folds into a compact "Dossier" list above the plug-ins, so nothing runs off the screen.

The CSS lives in `dist/plugin-browser.css`. The test is `tests/plugin-browser-browser.mjs` (workflow `plugin-browser.yml`).
