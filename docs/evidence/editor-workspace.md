# Workspace A acceptance

Scope: issue #27; production renderer changes from deployed baseline `77dfebd`.
The disposable prototype is not included.

- Workspace, backgrounds, foreground, multiple layers, controls, scopes,
  browser audio, forced WASM audio and playback: all passed against the final
  production assets. Tests use real editor controls, portable/shared restores,
  actual PNG output and decoded movie pixels/audio.
- Web and Electron builds passed; targeted ESLint and five storage tests passed.
- Separate Standards and Spec reviews cleared after fixes for restore/busy
  navigation, timeline reorder, hidden Player dimensions/redraw and wrong-tool
  painting. Dedicated regressions exercise these observable failures.
- Existing assertions were retained; older suites now navigate contextual tools
  and explicitly confirm intentional draft discard. The workspace suite tests
  cancellation independently. A test-only navigation mismatch for legacy
  foreground controls was corrected; no product behavior was relaxed.

Evidence on development host:
`E:/stop-motion-development/workspace-gate-visual` (workspace/background),
`workspace-gate-visual2` (foreground/layers), `workspace-gate-media` (remaining
five suites), `workspace-live-final` (expanded workspace regressions).
Actual red runs: `workspace-red`, `workspace-red2`, `workspace-red4`,
`workspace-red5`, `workspace-red-live2`.

![Desktop editor](editor-workspace-desktop.png)
![Mobile editor](editor-workspace-mobile.png)

Physical phone/camera acceptance remains #19. Draft recovery/revisions (#29),
unified undo/settings clipboard (#28), shot groups (#30) and editable text (#8)
are not represented as completed. Existing legacy backgrounds retain their
placement controls; editable underlay layers retain direct handles.
