Feature: Portable household movie editing
  Acceptance boundaries are the editor, rendered output, and restored projects.
  Run `python scripts/acceptance/release.py` after building production web assets.
  The Python suites exercise these scenarios through the browser and FFmpeg.

  @background
  Scenario: Background placement remains independent across frames
    Given a green subject, a two-colour background and a painted frame mask
    When I choose fit, fill or stretch and change placement and zoom
    Then preview and exported PNG and decoded MP4 pixels agree
    And duplicate edits, holds, undo and redo preserve independent frame settings
    And reload, project ZIP and another mobile-sized browser preserve the composition

  @foreground
  Scenario: Uploaded artwork stays editable and portable
    Given a frame with a legacy overlay and transparent foreground artwork
    When I resize, position, rotate, flip and change opacity
    Then the preview and exported PNG and decoded movie show the chosen transform
    And duplicates remain independent and undo restores previous edits
    And separate-browser ZIP and shared restoration retain the original asset bytes

  @audio @audio-wasm
  Scenario: Scene audio is synchronized in preview and the finished movie
    Given a three-second scene and an original two-second test tone
    When I import the tone with a half-second offset and fifty-percent gain
    Then playback and the decoded movie start sound after the half-second gap
    And the video transition remains at one second
    And the movie ends at three seconds with a silent tail and unclipped audio
    And WebCodecs, forced WASM fallback and native FFmpeg produce the same timing
    And reload, project ZIP and shared restoration preserve the audio and edits

  @layers
  Scenario: Multiple layers remain independent and portable
    Given two image layers above and two below the subject
    When I transform, reorder, hide, lock and delete layers
    Then each layer retains its independent placement and opacity
    And undo and redo restore stack order and pixels
    And duplicates, holds, reload and another browser retain the editable stack
    And PNG pixels equal preview pixels and decoded movie pixels agree
    And a missing visible image blocks Apply with a recoverable named warning
    And older foreground objects retain their appearance when upgraded

  @controls
  Scenario: Direct object manipulation stays precise, undoable and portable
    Given an image layer with an existing rotation on a nonsquare frame
    When I select, drag, resize and rotate it with mouse or browser touch gestures
    Then visible handles remain at least 28 screen pixels wide on a phone viewport
    And full-frame, edge, oversized, tiny and narrow objects keep distinct targets inside the preview
    And numeric fields provide precise alternatives to pointer gestures
    And alignment guides show centre and edge snapping without entering output pixels
    And a gesture creates one undo entry while a click preserves redo
    And Escape or touch cancellation restores the prior transform
    And locked objects cannot be transformed
    And Arrange preserves the mask edited explicitly in Paint mode
    And resetting a frame override then dragging retains the new override after Apply
    And duplicates, timeline undo, reload, ZIP and shared restoration retain editable transforms
    And exported PNG equals preview pixels and decoded movie pixels agree

  @audio
  Scenario: Bad audio does not destroy a valid soundtrack
    Given a saved valid soundtrack
    When I choose damaged or oversized input or restore damaged audio
    Then I receive a recoverable error and the valid soundtrack remains available

  @playback
  Scenario: Hidden frames consume no soundtrack time
    Given hidden opening and closing frames surrounding one visible frame
    When I play the scene with a soundtrack
    Then the visible frame appears immediately
    And hidden closing frames add no blank playback interval
    And resuming from a hidden frame skips immediately to the next visible frame
    And an all-hidden scene stays stopped


  @scopes
  Scenario: Objects retain explicit scope through timeline edits
    Given a scene object, a frame-local object and an inclusive fixed frame range
    When I import or capture another frame
    Then only scene objects continue onto the new frame
    And a frame override replaces that object's state independently until reset
    And changing a shared default preserves independent overrides and duplicate copies
    And moving a member retains its range object without including unrelated frames
    And inserting frames, deleting endpoints and changing holds never expand range membership
    And undo and redo restore the previous compositions and membership
    And save/reload, ZIP and shared restoration retain editable scopes
    And exported PNG and decoded movie pixels preserve scopes and hold duration
    And resetting or restoring an object can be followed by further edits before Apply
    And deleting a scoped default prevents its appearance in future captures


  @workspace
  Scenario: Contextual editing keeps the frame visible and protects drafts
    Given a real imported frame and editable artwork
    When I scroll the inspector or use a desktop, phone or short landscape view
    Then the proportioned frame stays above the usable timeline
    And Layers and Properties remain independently accessible
    And only Mask mode paints the subject
    When I change frames, reorder or leave while edits are unapplied
    Then cancellation preserves the draft and reordering waits for Apply
    When I Apply and return through Back or Live after resizing
    Then the animation preview has the new pixels and correct visible dimensions
    And an editor opened from Live can return directly to Capture
    When I restore an exported project ZIP
    Then a separate editable project opens successfully
