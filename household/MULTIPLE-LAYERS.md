# Multiple image layers — issue #4

The effects editor accepts several underlays and overlays with independent
position, size, rotation, flips and opacity. Its stack runs front to back with
the captured subject explicitly marked. Moving a layer through the subject
changes it between underlay and overlay. Hidden layers retain their settings;
locked layers remain selectable, but placement, replacement, deletion and
reordering are disabled until unlocked.

Layer edits have local undo/redo. Apply writes editable settings and the same
rendered pixels to the frame; applied edits use normal timeline undo/redo.
Duplicate frames receive independent metadata. Holds reuse their frame.

Composition version 2 adds an ordered array of image layers. Version 1
foreground objects render unchanged and upgrade only when a layer edit is made.
Legacy background placement and stretch overlays keep their rendering order.
Inline immutable image bytes remain in autosave, project ZIPs and shared
snapshots, including hidden layers. Both backends consume the same renderer
and normal composite/export pipeline.

An unreadable visible layer is named in the preview warning. The preview omits
that image so the remaining objects can be edited, while Apply refuses to bake
the incomplete stack. Select it and replace its image, hide it or delete it.
Replacing keeps the existing placement. Unlock first if needed.

## BDD acceptance

- Given an imported frame, when two underlays and two overlays are added and
  independently positioned with different opacity, then the stack and exact
  preview pixels reflect their own settings.
- Given a selected layer, when hidden or locked, then visibility changes pixels
  and locking disables transform, replacement, reorder and delete controls.
- Given overlapping layers, when reordered or deleted and then undone/redone,
  then order, editable values and preview pixels return. Moving across the
  captured subject changes the compositing side.
- Given an applied stack and a held frame, when duplicated and independently
  edited, then timeline undo/redo and reload preserve each frame's own stack.
- Given an applied project, when downloaded/restored as a ZIP or opened from
  shared storage in a separate mobile browser context, then the stack,
  transforms, locks, visibility and pixels survive.
- Given a restored project with damaged layer bytes, when the layer is replaced,
  then its name identifies the failure and the same placement renders again.
- Given an older version 1 foreground, when another layer is added, then its
  placement and pixels remain unchanged.
- Given the applied preview, when exported as PNG frames and a movie, then the
  PNG pixels match exactly and decoded movie pixels match within codec tolerance.

## Automated checks

Build with `npm run build:web`, then serve this worktree with an isolated store.
Restart the server with a fresh disposable `--store` directory between suites,
because the older visual suites open the first shared snapshot on the shelf.
Alternatively, `python scripts/acceptance/release.py` automatically isolates
storage and includes this suite; use `--suite layers` for this feature alone.

```powershell
python household/serve-trial.py --port 8884 --store C:/temp/eagle-layers-snapshots
python household/test-multiple-layers.py
$env:EAGLE_PLACEMENT_URL='http://127.0.0.1:8884/'
python household/test-background-placement.py
$env:EAGLE_FOREGROUND_URL='http://127.0.0.1:8884/'
python household/test-foreground-object.py
```

The new acceptance generates original solid-colour images, uses the real UI,
downloads real archives/exports and uses a separate browser storage context for
restoration. `EAGLE_LAYERS_URL` and `EAGLE_LAYERS_ARTIFACTS` override its URL and
evidence folder. Pillow, Python Playwright with Edge and FFmpeg are required.
The test uses the installed ffmpeg-static executable when FFmpeg is absent from
PATH. Existing background and foreground acceptance protect legacy appearance.

## Red/green record

1. Before implementation, the editor acceptance failed at `Underlay image`:
   no such control existed. It then passed four independent layers and pixels.
2. After that slice passed, the next test failed waiting for `Layer locked`.
   Adding selection state, visibility/locks, reorder/delete and local history
   passed the slice. The 50% blend expectation was corrected from 128 red to
   Canvas's 127 red (8-bit alpha rounding).
3. After stack persistence passed, damaged-asset acceptance failed because the
   editor showed only the generic decode error. Named warnings, an incomplete
   preview, guarded Apply and replacement passed the recovery slice.

Physical camera, touch-device and packaged Electron execution remain outside
these browser acceptance checks. No deployment or publishing is part of this
issue branch.
