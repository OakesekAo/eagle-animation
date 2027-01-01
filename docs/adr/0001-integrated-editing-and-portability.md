# ADR-0001: Keep graphics and audio inside Eagle

Status: accepted from the household product discussion, 2026-12-31.

## Context

The existing app captures/imports frames and bakes simple effects into images.
The household needs editable graphics, text, granular keying/masks and audio
without moving projects into a separate finishing application.

## Decision

Keep capture, composition and soundtrack editing in the fork. Retain upstream
history and isolate contributions that can be proposed upstream.

Introduce composition capabilities in usable vertical increments. Preserve
source images and current projects. Store editable values and immutable asset
references; preview and finished exports must agree. Initially use the existing
composite path so new controls produce exportable results immediately.

Save applied settings on the frame while retaining scene defaults for untouched
frames. Duplicates receive independent editable values; holds reuse the same
state. Later multi-object editing extends these explicit frame/scene semantics.

Use the editor UI plus exported output and archive restoration as acceptance
boundaries. Audio acceptance includes a decoded final mix, not playback alone.
Physical camera/phone and uneven-key tests remain explicit release checks.

## Consequences

The fork owns integration, migrations, undo, assets, touch interaction and
export verification. Reusable libraries may be selected within each issue;
none is mandated solely by the earlier options research.

The shared shelf continues to hold independent copies. Live collaboration,
private per-user project ACLs and surround delivery need separate decisions.
