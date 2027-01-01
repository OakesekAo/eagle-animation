# Editor workspace redesign - approved layout A

This records the January 1 usability report against the Tower release merged
through PR #26. Layout A is approved; issue #27 implements the first production increment.

## Required experience

- Keep the frame centered and visible while editing. Inspectors and drawers
  scroll independently; opening help must not push the frame off screen.
- Make the active layer obvious on both the canvas and layer list. Use direct
  selection, dragging, resize handles and rotation as the primary controls.
  Keep numeric entry available for precision.
- Support direct background placement/cropping as well as image-layer placement.
  Distinguish canvas view zoom from scaling an object.
- Provide visible Undo/Redo and keyboard shortcuts for transforms, keying,
  backgrounds and mask strokes. A continuous gesture is one undoable operation.
- Recover unfinished edits automatically. Provide incremental saved versions,
  visible save status and recovery from a failed save.
- Copy a frame's effect settings and paste them to other frames explicitly.
  Offer mask copying separately; pasted local objects must remain independent.
- Replace paragraphs with short labels and accessible help popovers. Help must
  work with touch and keyboard, not require hover.
- Keep timeline navigation available while editing so a new frame does not
  require closing and reopening an effects window.
- Make the two requested views explicit before selecting the workspace layout.
- Rework the timeline toolbar around editing actions users can actually use:
  Edit selected frame/layer, Mask, Green screen, Copy/Paste settings,
  Duplicate independently, Hold, Hide, Delete and visible Undo/Redo. Put
  capture-only guides in the capture context. Use an overflow menu on small
  screens, rather than an unreadable row of unexplained icons.
- As a follow-on convenience, let users select frames and create a named Shot.
  Show the grouping on the timeline and allow shared green-screen rules and an
  explicitly shared mask, while retaining per-frame overrides.

## Source audit

The audit was read-only and did not reproduce the user's project in a browser.

| Finding | Source |
| --- | --- |
| Effects is a full-screen modal containing a long scrolling form. Controls precede the preview. | `views/Animator.jsx`, `components/LabEffects/index.jsx`, `components/LabEffects/style.module.css` |
| The toolbar pencil targets legacy capture masking, requires `currentFrame.masking`, and does not open the new effects mask editor. | `components/ControlBar/index.jsx`, `views/Animator.jsx` |
| Grid, difference and onion controls are camera-view guides disabled on a selected stored frame. | `components/ControlBar/index.jsx` |
| The capture mask-mode button can look available on a selected frame even though its action is a no-op there. | `components/ControlBar/index.jsx` |
| Direct handles exist for image layers in Arrange mode; legacy backgrounds still use position/zoom sliders. | `components/LabEffects/Layers.jsx`, `components/LabEffects/ObjectControls.jsx` |
| Timeline history is in-memory, capped at 50 entries. Effects has separate composition history; it does not cover every setting or mask stroke. | `hooks/useHistory.js`, `components/LabEffects/Layers.jsx` |
| Project keyboard undo is disconnected while the effects modal is open. | `views/Animator.jsx` |
| Project autosave overwrites current state and does not surface save failures. Unapplied settings and masks are modal state, not saved drafts. | `hooks/useProject.js`, `components/LabEffects/index.jsx` |
| Manual shared ZIP snapshots exist; automatic revision history and settings clipboard do not. | `core/labArchive.js`, `components/LabEffects/index.jsx` |
| Existing range scopes apply to image layers, not named shot groups with shared keying/mask rules. | `core/labScopes.js` |

## Timeline and shot proposal

The editing toolbar should open the appropriate inspector and preserve the
selected frame and visible canvas. “Hold” changes display duration; “Duplicate”
creates an independently editable frame. Do not retain the old misleading
duplicate label for a duration increase.

A Shot is a named group inside a scene, not another scene or a different
desktop/mobile layout. Requested behavior, with detailed semantics tracked in #30:

- Select several timeline frames, choose Group as shot, then name it.
- Display a colored timeline band with expand/collapse and select-group actions.
  Collapsing changes presentation only, not playback or export.
- Identify members by stable frame IDs, consistent with existing layer ranges.
  Reordering and holds retain membership; adding new members is explicit.
- Select Frame / Shot / Scene as the target of a supported settings operation.
  Clearly distinguish changing shared shot rules from overriding one frame.
- Share key color, tolerance and softness as shot rules. Offer Copy once and
  Link to shot rules separately so later group edits have predictable effects.
- Share a mask only through an explicit action, with a preview and a defined
  coordinate mapping. One painted mask may not fit a moving subject or frames
  of different dimensions; keep independent per-frame mask edits available.
- Add/remove members and ungroup without deleting source images or silently
  removing their visible applied effects.
- Preserve shot names, membership, rules and overrides in recovery, revisions,
  portable ZIPs and shared snapshots.

For the first iteration, propose one shot per frame to avoid conflicting
overlapping keying rules. Insertion/capture adds members only explicitly; ungrouping retains resolved
appearance. Detailed rule/override semantics belong to #30. Shot groups are a requested
nice-to-have; the fixed-stage workspace and reliable editing/saving come first.

## Decisions and remaining policy questions

- Layout A is selected. Keep Capture and Edit distinct; mobile uses a bottom
  drawer without scrolling the frame away. No further layout interview blocks
  implementation.
- Text backgrounds start transparent, with opt-in fill independent of text color.
- Existing snapshot shelf visibility stays unchanged. Whether future automatic
  Tower revisions use that shelf must be settled for #29; do not imply privacy.
- Revision retention/quota requires a bounded documented policy in #29. Do not
  display a remote Saved state before the server acknowledges success.

## Proposed delivery boundaries

1. **Workspace prototype:** compare the requested views on the existing Animator
   surface with real frame proportions and timeline density. Mutations use
   isolated in-memory state. Validate short/wide frames, desktop and touch,
   selection visibility and independently scrolling controls.
2. **Workspace integration:** persistent stage, contextual inspector, layer list,
   discoverable editing tools, accessible help and honest disabled states.
   Preserve old project appearance and existing import/export behavior.
3. **Unified edit history and clipboard:** one draft command boundary for layer,
   mask, background and key changes. Copy resolved appearance without copying
   scene/range identity implicitly; preserve asset references and optionally
   include masks. Render all destinations before one committed operation.
4. **Recovery and revisions:** save unapplied drafts, serialize writes, surface
   pending/saved/error states, retain bounded durable revisions, and restore as
   an undoable action or separate project. Do not mutate immutable asset bytes.
5. **Release acceptance:** run current export/persistence/audio regression gate
   plus observable workspace and recovery scenarios before fork merge and Tower
   deployment. Preserve existing project data and retain rollback.
6. **Shot groups:** named timeline groups and explicit group-wide keying/mask
   operations, built on the tested selection, history and recovery boundaries.
   Run the same persistence/export gate before a separate release.

## Behavior scenarios to implement test-first

- Given an open inspector, when its properties scroll, the whole frame and
  active-layer indication remain visible.
- Given a background, when dragged/resized/cropped, the preview and export agree.
- Given a small/rotated object on a short/wide preview, mouse and touch handles
  remain reachable without scrolling away from the frame.
- Given a selected layer, when changing frames or hiding/locking that layer,
  selection and available tools update clearly.
- Given mask strokes and property edits, Undo/Redo restores each complete
  operation; typing in a field retains normal text-editing shortcuts.
- Given copied effects, pasting to another frame preserves its source image,
  creates independent editable objects and leaves unrelated frames unchanged.
- Given unapplied edits, reload or browser termination permits draft recovery.
- Given a failed or out-of-order save, the app reports it and does not overwrite
  a newer revision with older state.
- Given saved revisions, restoring retains all referenced images, masks, scopes
  and audio and does not silently overwrite other saved projects.
- Given a disabled control, keyboard/touch users can learn why and find the
  appropriate alternative.
- Given a selected stored frame, toolbar Mask and Green screen open working
  editing tools; camera-only controls do not appear as available no-op actions.
- Given a shot's shared key settings, changing those rules updates its members,
  preserves explicit frame overrides and leaves frames outside the shot alone.
- Given a grouped mask operation, preview and exported pixels agree for every
  member; different frame dimensions receive explicit mapping or a clear
  rejection before any partial update.
- Given shot membership changes, undo/redo, reload and archive restore retain
  the intended members, timing, rules and independent frame edits.

The disposable prototype remains on design/editor-workspace. Production work starts from the tested household baseline in feature/editor-workspace; only reviewed, passing releases can replace the Tower app.

## Prototype reference

The disposable implementation stays on branch `design/editor-workspace`, under
`src/renderer/components/EditorWorkspacePrototype/`. Its selected layout A and
transparent text background behavior informed this plan. That code is not part
of the production feature branch. The prototype's checkpoints are memory-only;
production persistence and export use the existing app paths.

## Approved implementation sequence

The user selected layout A and authorized implementation after the functional
prototype. Capture and Edit remain separate modes; Edit keeps layers left,
frame centered, properties right and the timeline below. Mobile uses a bottom
drawer with the frame above. New editable speech/title/text has no background
by default; an explicit toggle and color enable a filled background (issue #8).
The prototype is evidence of workflow intent, not reusable production state or
proof of durable saving.

| Issue | Increment | Dependencies |
| --- | --- | --- |
| [#27](https://github.com/OakesekAo/eagle-animation/issues/27) | Fixed stage, layer rail, contextual tools, mobile drawer and guarded navigation | Existing #5/#6 complete |
| [#28](https://github.com/OakesekAo/eagle-animation/issues/28) | Unified draft undo and independent settings clipboard | #27 |
| [#29](https://github.com/OakesekAo/eagle-animation/issues/29) | Durable draft recovery, honest save status, bounded revisions | #27 |
| [#30](https://github.com/OakesekAo/eagle-animation/issues/30) | Named shots, linked key rules and explicit group mask actions | #27, #28 |

Test seams remain the already approved public browser editor workflow,
persistence/portable restoration and exported pixels/audio. Start each increment
with a failing observable scenario, implement it, then run the relevant release
regressions and separate Standards/Spec reviews. No confirmation is needed to
start #27. Retention/privacy defaults for automatic remote revisions must be
settled and disclosed when implementing #29; they do not block the workspace.
