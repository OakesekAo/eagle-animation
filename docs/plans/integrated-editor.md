# Integrated editor delivery plan

Parent spec: [#1](https://github.com/OakesekAo/eagle-animation/issues/1). Requirements: [spec](../specs/integrated-editor.md).

Each ticket is a complete, verifiable increment. Read the issue and its blockers in a fresh implementation context. All tickets start open; native dependencies determine the available frontier.

| Issue | Feature | Blocked by |
| --- | --- | --- |
| [#2](https://github.com/OakesekAo/eagle-animation/issues/2) | Fit, fill and position backgrounds with frame-specific saved effects | None |
| [#3](https://github.com/OakesekAo/eagle-animation/issues/3) | Place an editable foreground image with resize, rotation and flip | #2 |
| [#4](https://github.com/OakesekAo/eagle-animation/issues/4) | Edit multiple foreground and background layers | #3 |
| [#5](https://github.com/OakesekAo/eagle-animation/issues/5) | Keep layers across frame ranges, new captures and independent duplicates | #4 |
| [#6](https://github.com/OakesekAo/eagle-animation/issues/6) | Drag, resize, rotate and align objects with mouse or touch | #4 |
| [#7](https://github.com/OakesekAo/eagle-animation/issues/7) | Browse and reuse uploaded artwork from an in-app asset shelf | #4 |
| [#8](https://github.com/OakesekAo/eagle-animation/issues/8) | Add editable titles, captions and speech-bubble text | #4 |
| [#9](https://github.com/OakesekAo/eagle-animation/issues/9) | Create shapes, reusable groups and starter artwork presets | #7, #8, #5 |
| [#10](https://github.com/OakesekAo/eagle-animation/issues/10) | Refine green screen with eyedropper, spill controls and matte preview | #2 |
| [#11](https://github.com/OakesekAo/eagle-animation/issues/11) | Paint precise masks with hardness, opacity, zoom and undo | #2 |
| [#12](https://github.com/OakesekAo/eagle-animation/issues/12) | Apply independent masks and keying to individual layers | #5, #10, #11 |
| [#13](https://github.com/OakesekAo/eagle-animation/issues/13) | Import one timed audio clip and export a movie with sound | None |
| [#14](https://github.com/OakesekAo/eagle-animation/issues/14) | Arrange voice, music, effects and ambience on a waveform timeline | #13 |
| [#15](https://github.com/OakesekAo/eagle-animation/issues/15) | Record microphone voice clips directly into the project | #14 |
| [#16](https://github.com/OakesekAo/eagle-animation/issues/16) | Anchor cues to frames and offer explicit ripple editing | #14, #5 |
| [#17](https://github.com/OakesekAo/eagle-animation/issues/17) | Mix tracks with fades, loops, mute, solo and master metering | #14 |
| [#18](https://github.com/OakesekAo/eagle-animation/issues/18) | Lower music automatically during voice clips with adjustable ducking | #15, #17 |
| [#19](https://github.com/OakesekAo/eagle-animation/issues/19) | Verify the integrated editor on real devices and representative projects | #9, #6, #12, #16, #18 |

Start with background placement and frame settings; the first audio import/export path has no visual-layer blocker and can be scheduled independently. Later features remain pending until their own end-to-end acceptance passes. GitHub is the source of truth for issue status.

## Delivery record

- **#2 complete:** [PR #20](https://github.com/OakesekAo/eagle-animation/pull/20)
  merged into `household`. Fit/Fill/Stretch, placement/reset and independent frame
  settings passed browser UI, duplicate/hold/mask/undo, reload, mobile-sized
  ZIP/shared restore and PNG/decoded MP4 pixel checks. Separate Standards and Spec
  reviews found no blockers. Production web build, targeted semantic ESLint and
  five companion-server tests passed.
- **#3 complete:** [PR #22](https://github.com/OakesekAo/eagle-animation/pull/22)
  adds one foreground image with position, dimensions, rotation, horizontal and
  vertical flips, opacity and reset/remove. Versioned settings retain the
  original image bytes. Duplicate/hold/undo, reload, separate mobile-sized
  ZIP/shared restoration, legacy overlay appearance and PNG/decoded movie pixels
  passed.
- **#13 complete:** [PR #21](https://github.com/OakesekAo/eagle-animation/pull/21)
  adds one scene soundtrack with time offset and gain, synchronized playback and
  movie audio. Reload, ZIP/shared restoration, rejected invalid/oversized imports
  and damaged archives passed. Decoded audio/video verified timing, gain,
  padding and sample headroom. WebCodecs, forced audio-encoder fallback to WASM
  and the native FFmpeg argument path passed.

All three acceptance suites passed against the combined production web build.
The combined Electron build, targeted semantic ESLint and five storage tests
also passed. The storage run had one transient Windows connection-abort error
while rejecting a cross-origin request; rerunning the unchanged suite passed.
ESLint excluded the repository's existing Prettier formatting baseline through
a command-line override; no lint configuration was weakened.

Next available work includes #5 (layer scopes), #6 (direct manipulation),
#7/#8 (artwork and text), #10/#11 (finer keying and masks) and #14 (multitrack
waveform editing). Layer objects use labeled controls; direct manipulation
handles belong to #6. The soundtrack
supports one imported clip per scene; microphone recording, mixing and ducking
remain in their linked follow-on issues.

Merging a feature does not update Tower. Physical phone/camera and Electron
runtime checks remain distinct from desktop browser and emulated-mobile checks.

## Release regression gate

Given/When/Then scenarios and an isolated companion-server runner now live in
`scripts/acceptance/release.feature` and `release.py`. Each suite receives its own
snapshot shelf, avoiding tests accidentally restoring another suite's project.
Live audio assertions exclude offline render contexts.

Release review found hidden opening/closing frames consumed preview time even
though export omitted them. Regression tests first failed on the hidden red
frame, then on late stopping and silent selected-hidden resume. Playback now
skips hidden frames at start, resume and loop boundaries, stops at the visible
scene end, and leaves all-hidden scenes stopped. Tests verify visible pixels,
audible output and bounded completion time. Import documentation now describes
browser sample-rate normalization rather than an unenforced source-rate limit.

Physical-device and representative real-footage acceptance remains #19.
Localization of household controls and consolidation of codec configuration
remain nonblocking maintenance follow-ups.

## Multiple-layer increment

Issue #4 adds ordered image layers above and below the captured subject,
independent transforms/opacity, hide/lock/select, undoable reorder/delete and
recoverable missing assets. Older version 1 foregrounds retain their appearance
and upgrade only when edited. Applied stacks survive independent duplication,
holds, reload, ZIP and shared restoration. The new suite checks four layers,
crossing the subject, nonsquare rotation/flipping, exact PNG/preview equality
and decoded movie pixels. Both review axes cleared the implementation.
The release runner includes this suite with its own disposable snapshot shelf.


## Layer scope increment

Issue #5 adds explicit Frame, Frame range and Scene object scopes. Inclusive
range endpoints are resolved to fixed frame identities at Apply. New inserted
frames stay outside that range; reorder follows member identities, deleted
endpoints do not expand it, and holds retain a single composition. The range
controls retain a deleted-boundary label until the default is explicitly reset.
Editing a default's image or transform keeps that fixed membership, including
after endpoint deletion; changing the actual endpoints explicitly selects a new
range.

Scene objects continue onto imports and captures. Ordinary edits replace the
whole object on one frame; Reset frame override rejoins the shared default.
Locally removed instances can be restored from the effects panel. Edit scoped
default is required to change shared scope, membership or values, or remove the
shared object. Converting to Frame without that toggle detaches a local copy.
Duplicates always receive independent editable local copies. Existing legacy
foregrounds retain their stored version until a layer edit upgrades them.

The `scopes` release suite exercises editor controls, rendered pixels, timeline
identity, two-tick holds, exports and independent archive/shared restoration.
Rendering completes before project state changes, so a failed Apply retains the
saved project. Physical device/camera validation remains part of issue #19.

## Direct object controls increment

Issue #6 adds an Arrange mode over the raster preview. Object selection follows
the visual layer order and transformed frame-pixel geometry. Corner handles
resize around the opposite corner; a separate round handle rotates. Mouse and
touch gestures capture their pointer, and one completed transform creates one
layer-undo step. Escape, pointer cancellation and lost capture restore the whole
starting composition; a click without movement preserves redo. Locked layers
remain selectable without transform handles. Numeric fields accompany the
existing sliders. Numeric drafts commit on blur or Enter, Escape restores the
draft, and each commit is one undo step. Numeric positions support off-frame
placement; the sliders expand to display the current position.

Snapping aligns the selected object's axis-aligned bounds or centre to canvas
edges/centres and other visible objects within six screen pixels. Rotation snaps
within three degrees of fifteen-degree increments. The checkbox disables
snapping for free placement. Guides and 28-screen-pixel handles are SVG elements
separate from the composite canvas, so normal exports contain only artwork.
Handles stay inside the preview for full-frame and oversized objects; crowded
targets fan out with leader lines to their actual corners. Short panoramic
previews use a horizontal control row. Pointer geometry
continues to use the object's original transform.
Paint remains the initial mode; adding/selecting an object enters Arrange.
The explicit Paint manual mask button returns to frame-mask editing.

The `controls` release suite covers real mouse and CDP touch actions at desktop
and mobile viewport sizes, full-frame/edge/oversized/tiny/narrow target reachability,
rotated resize/rotation, cancellation, locking,
one-gesture undo and no-op redo preservation. It verifies reset-then-drag scoped
overrides, independent duplicates, timeline undo, reload, separate ZIP/shared
restoration, explicit mask retention, PNG equality and decoded movie pixels.
Browser touch emulation does not replace physical phone/camera acceptance in #19.


## Accepted workspace redesign

The user selected prototype layout A and authorized production implementation.
See [workspace decisions](editor-workspace-redesign.md). New issues are native
children of #1 with native blockers:

- #27: fixed canvas, layer rail, contextual tools and mobile drawer (active).
- #28: unified draft undo and independent settings clipboard (blocked by #27).
- #29: durable drafts, honest save state and bounded revisions (blocked by #27).
- #30: named shots and explicit group key/mask rules (blocked by #27 and #28).

Text issue #8 additionally requires transparent backgrounds by default with
an explicit filled-background option. The prototype does not implement durable
saving or production editable text. Existing household release through #26
remains the Tower baseline until the redesigned release passes its own gate.
