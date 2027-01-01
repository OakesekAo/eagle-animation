# Editing workspace

Open **Effects & project files** from the animation screen to edit the selected
frame. The workspace uses the approved layout A: layers on the left, the frame
in the center and properties on the right, with the timeline below. Properties
and layers scroll independently. On narrow screens use **Show layers** or
**Show properties** to change the bottom drawer; the frame stays above it.

Select an image in the layer list or on the frame. **Arrange** provides drag,
resize and rotation handles; **Mask** paints the subject mask. **Green screen**,
**Background** and **Project files** open their own property groups. Expand
**Help** or **About layers** for instructions. Precise numeric alternatives
remain available. Existing legacy backgrounds still use placement controls;
editable underlay image layers have canvas handles.

Edits preview immediately. **Apply to this frame** commits the rendered result;
scene application remains an explicit action. The header reports unapplied
changes. Changing frames or leaving asks before discarding those edits;
reordering requires applying or leaving first. Layer Undo/Redo covers layer
changes and complete transform gestures. Unified undo for keying, backgrounds
and mask strokes is tracked separately in #28.

Applied projects continue to autosave in this browser. This increment does not
claim durable recovery of unapplied drafts or automatic Tower revision history
(#29). Use the existing project ZIP/shared snapshot controls for portable
backups. Settings clipboard (#28), named shots (#30) and editable text (#8) are
separate increments. New text will start transparent when that feature ships.

Before release, run the workspace acceptance scenario, existing layer/effect/
audio export and restoration suites, production web/Electron builds, targeted
lint and companion-server tests. Physical phone/camera acceptance remains #19.
