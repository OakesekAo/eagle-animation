# Integrated editor roadmap

Status: accepted product direction, implementation in progress. All editing
remains inside Eagle. See [the spec](../docs/specs/integrated-editor.md) and
[the issue plan](../docs/plans/integrated-editor.md) for requirements and delivery
dependencies. GitHub issues track completion; this roadmap does not claim
planned features are already shipped.

## 1. Editable composition and frame persistence

Introduce versioned project metadata for assets, objects, transforms, effects
and timing. Keep original frame images and existing project data recoverable.

Objects include captured frame imagery, background images, transparent artwork,
text, shapes and groups. Each has stable identity, position, scale, rotation,
opacity, visibility, lock state and stacking order. Support multiple background
and foreground layers, fit/fill/contain, crop, flip, alignment and undo/redo.

Define object scope explicitly: one frame, an inclusive frame range, or a scene.
Scene objects continue into new captures. Duplicating a frame makes independent
editable state while sharing immutable asset bytes. Editing the duplicate must
not unexpectedly modify its source. Holds retain the same composition for the
held duration. Scene edits and per-frame overrides need distinct UI actions.

Use one composition pipeline for editor preview, playback, image export and
video export. Archive referenced assets once; preserve layers, fonts, masks,
effects and scopes in local saves, project ZIPs and shared snapshots.

Acceptance:

- Move, resize and rotate foreground art and a separate background using mouse
  and touch; stacking and opacity agree in preview and decoded exports.
- Duplicate, hold, reorder and delete frames without losing object state or
  affecting unrelated frames. Undo/redo restores the complete edit.
- Restore existing raster-effect projects and new layered projects; a separate
  browser restores an archive with all editable objects and assets.
- A missing asset gives a recoverable error rather than silently changing
  rendered output. Test larger image sequences and memory use.

## 2. Asset shelf and editable text

Provide searchable categories for artwork, backgrounds, characters, props,
shapes, arrows, speech bubbles, titles and credits. Support upload, favorites,
recent assets, reusable groups and drag/drop or a touch-friendly Add action.
Keep library assets separate from project instances.

Text controls include wording, font, size, color, outline, alignment, opacity and
background. Bundle usable fonts or archive their references/bytes as permitted
so restoration and export do not depend on a particular device's installed
fonts. Preserve the original license/attribution with each distributed asset.
Start with user uploads and clearly licensed assets; no external asset packs
have been selected or installed.

Acceptance: insert art and text, duplicate a frame, modify the duplicate, reopen
on another device, and verify fonts, transforms and output. Saved projects
remain self-contained if an item is later removed from the shared library.

## 3. Granular keying, masks and layered backgrounds

Build on the composition model rather than adding another destructive filter.

- Key color eyedropper, tolerance, edge softness/feather, spill suppression and
  matte contraction/expansion; preview the alpha matte on a checkerboard.
- Keep/remove regions to protect a subject or exclude unwanted set areas.
- Mask brush size, hardness, opacity, erase/restore, zoom/pan, undo and optional
  inversion. Keep individual frame masks; copying a mask is an explicit action.
- Independent masks and effects on individual layers; multiple underlays and
  overlays, each with its own transforms and opacity.
- Explicit apply/copy settings actions for a frame, range or scene.
- Before/after and matte views; later investigate polygon masks and live camera
  key preview after profiling device performance.

Acceptance includes real unevenly lit green/blue backgrounds, fine edges,
partially transparent areas, protected subject colors, and reversible edits.
Preview and decoded PNG/MP4 output must agree. Synthetic tests alone are
insufficient for approving key quality.

## 4. Integrated multitrack audio and export

Provide independent voice/dialogue, music, effects and ambience tracks with
multiple clips per track. Multiple editable tracks initially mix to stereo.

- Import user audio and record a microphone, subject to browser permission.
- Waveforms; move, trim, split, duplicate and loop clips; frame/time snapping.
- Clip and track gain, mute, solo, fades, master gain and a level meter.
- Dialogue markers and scrubbing; later add adjustable music ducking with
  attack/release and amount controls.
- Frame-anchored cues follow their chosen frame. Time-anchored clips keep their
  time unless ripple editing is selected. Define and display behavior when FPS,
  holds, frame order or scene length changes.
- Save source audio plus non-destructive edits and automation in project
  archives and shared snapshots.
- Render the same timing and mix in playback and the finished movie. Assess
  browser export versus a bounded server render before selecting a backend.

Acceptance:

- Use original test tones and recorded speech to check trim, split, looping,
  gain, fades, mute, solo, synchronization and total output duration.
- Insert/delete frames, change FPS and extend holds; verify both anchor modes.
- Decode exported video and audio to verify synchronization, audibility,
  clipping behavior and the final mix. Playback alone is not completion.
- Restore on another browser with all audio and edits present; test missing
  microphone permission, unsupported codecs and long projects.

Eagle's experimental audio branch is a reference, not a ready implementation.
Any reused library must support the project's licensing and mobile requirements.
This phase concerns editing user-provided audio and original test material.

## Delivery sequence

1. Versioned composition model, migration and archive/duplicate semantics.
2. Visual layer controls and matching exports, including background placement.
3. Asset shelf, text and reusable groups.
4. Granular key/mask controls with real-footage acceptance.
5. Audio model, waveform editor and microphone recording.
6. Mixed audio/video export, portable persistence and synchronization checks.
7. Ducking, keyframes, motion paths and further capture conveniences.

Each increment needs a usable review build and targeted checks before joining
the stable release. Reuse isolated, upstream-friendly improvements in separate
contribution branches. No automatic production rollout or reliable full-scope
delivery estimate is implied by this roadmap.
