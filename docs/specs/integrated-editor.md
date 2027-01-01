# Integrated graphics and audio editor

## Problem Statement

Household animators can capture and import frames, but artwork and backgrounds
stretch to the frame. They cannot arrange editable objects, preserve them
predictably across frame edits, or make a soundtrack in the app. Using a separate
finishing editor interrupts the stop-motion workflow.

## Solution

Extend the Eagle fork with persistent visual objects, an asset/text library,
more precise keying/masking and a multitrack soundtrack. Keep importing,
capturing, editing, restoring and final export inside the same application.
Deliver usable increments while retaining existing projects.

## User Stories

1. As an animator, I want backgrounds to fit, fill or stretch so their proportions are deliberate.
2. As an animator, I want to move and scale a background so the set lines up with my subject.
3. As an animator, I want to add transparent artwork and move, resize, rotate and flip it.
4. As an animator, I want multiple foreground/background layers with explicit stacking.
5. As an animator, I want to hide and lock objects to edit crowded scenes.
6. As an animator, I want a frame duplicate to retain graphics while allowing independent changes.
7. As an animator, I want held frames to preserve the same visual composition.
8. As an animator, I want objects scoped to a frame, range or scene.
9. As an animator, I want scene objects to continue into newly captured frames.
10. As an animator, I want undo/redo to restore an entire composition edit.
11. As a phone user, I want touch controls and a tap-to-add alternative to drag/drop.
12. As an animator, I want a searchable shelf for art, props, backgrounds and my uploads.
13. As an animator, I want favorites, recent assets and reusable grouped objects.
14. As an animator, I want text that remains editable, with font, color, outline and alignment.
15. As an animator, I want shapes, arrows, speech bubbles and title/credit presets.
16. As an animator, I want saved projects to contain the assets and fonts they need.
17. As an animator, I want an eyedropper to select the screen color from my frame.
18. As an animator, I want spill suppression and edge adjustments for a cleaner key.
19. As an animator, I want alpha/before-after views so I can inspect fine edges.
20. As an animator, I want adjustable mask size, hardness and opacity with erase/restore.
21. As an animator, I want protected regions and explicit mask copying between frames.
22. As an animator, I want masks and effects on individual layers.
23. As an animator, I want separate voice, music, effects and ambience tracks.
24. As an animator, I want to import my audio and record microphone clips.
25. As an animator, I want waveforms and markers for animating to dialogue.
26. As an animator, I want to move, trim, split, duplicate and loop audio clips.
27. As an animator, I want clip/track volume, mute, solo, fades and master metering.
28. As an animator, I want optional music ducking during speech.
29. As an animator, I want cues that follow frames or remain at a fixed time.
30. As an animator, I want clear behavior when FPS, holds or scene length changes.
31. As an animator, I want sound in my exported movie with the same mix as playback.
32. As an animator, I want saves, ZIP backups and shared snapshots to retain all edits.
33. As an existing user, I want older projects to retain their original appearance.
34. As a maintainer, I want to update from upstream and contribute isolated improvements.

## Implementation Decisions

- Keep both renderer backends working; follow the existing backend action bridge.
- Use additive, versioned composition metadata with immutable assets. Retain
  originals and existing legacy effect behavior.
- First extend the current composition pipeline with background placement and
  applied per-frame settings. Build additional editable objects in later slices.
- Use one composition result for preview and final image/movie output.
- Defaults for existing projects reproduce stretching; new controls are explicit.
- Distinguish frame/range/scene edits, independent duplicates and holds.
- Persist referenced assets and editable values in autosave and portable/shared
  snapshots; restore to an independent project.
- Keep the established common snapshot shelf; no collaborative merge is implied.
- Initially mix editable audio tracks to stereo. Define frame versus time
  anchors and explicit ripple operations before exposing those controls.
- Select canvas/audio libraries and export backend within their tickets after
  compatibility and license checks. Reuse upstream experiments selectively.
- Use bounded uploads and confined folder browsing; retain existing folder
  import order and storage protections.

## Testing Decisions

- Test observable behavior rather than private helpers or internal call counts.
- Primary boundary: real browser editor interaction through preview, save/reopen,
  project archive restore and exported output. Existing deployed acceptance
  already exercises this boundary.
- Use deterministic original images to verify pixels, aspect ratio, transforms,
  compositing, duplicate independence and frame-scoped state.
- Use original test tones/recorded speech to verify decoded mixed audio,
  synchronization and timing after scene edits. A silent export is a failure.
- Reuse storage API tests for snapshots, host/origin checks and confined folders.
- Run targeted lint, production web build and appropriate browser checks per
  issue. Preserve dual-backend compatibility and verify portable round trips.
- Include real phone/camera and unevenly lit key footage before claiming
  full-device or real-key-quality acceptance.

## Out of Scope

Live collaborative editing, a separate finishing application, automatic NAS
sync, private project ACLs, surround delivery and importing protected music from
external sources. Live camera chroma preview and animation keyframes are later
extensions rather than blockers for the initial editable-object release.

## Further Notes

This spec records the agreed direction, not shipped functionality. Parent and
child issues live in the fork; dependencies determine which ticket can start.
The initial background-placement slice is independently usable while later
layers, library and audio tickets remain open.
