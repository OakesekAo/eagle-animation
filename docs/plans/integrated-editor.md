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
- **#3 in progress:** the single editable foreground image is now unblocked.
- **#13 in progress:** the first timed soundtrack is undergoing export,
  persistence and recovery acceptance.

Merging a feature does not update Tower. Physical phone/camera and Electron
runtime checks remain distinct from desktop browser and emulated-mobile checks.
