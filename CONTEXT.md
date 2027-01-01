# Eagle household domain

| Term | Meaning |
| --- | --- |
| Project | Editable film containing scenes, frame references and associated assets |
| Scene | Ordered frames with an FPS value and optional persistent visual objects |
| Frame | One editable captured/imported image entry with stable identity |
| Hold | One frame displayed for multiple timeline ticks, using its length |
| Duplicate | A new frame identity with independent editable state, reusing immutable asset bytes |
| Source image | Retained original pixels used when rendering changed effects |
| Composite | Rendered frame pixels consumed by the existing timeline and movie/image exporters |
| Layer | An independently editable visual object with transform, opacity and stacking position |
| Background / underlay | A layer below the captured subject |
| Overlay | A layer above the captured subject |
| Mask | Alpha control belonging to a frame/layer, with explicit copy actions |
| Scene scope | An object persists through a scene, including new captures |
| Frame override | State for one frame that does not rewrite unrelated frame state |
| Asset | Immutable image, font or audio bytes referenced by editable project state |
| Shared snapshot | A portable project stored on the companion server, opened as a separate copy |
| Audio track | Editable collection of voice, music, effects or ambience clips |
| Frame-anchored cue | Audio whose start follows its associated frame |
| Time-anchored clip | Audio whose start stays at a time unless ripple editing is requested |
| Ripple edit | An explicit operation that also shifts later timed content |

The extension retains original images and masks while exporting raster
composites. Applied frame settings contain independently editable ordered image
layers above/below the subject; duplicates copy editable state independently.
Scene/range objects use scene definitions and stable frame identities. A range
freezes the inclusive endpoints' member IDs at Apply; insertion does not extend it,
reordering carries membership, deletion removes only that frame, and holds keep
one composition. Scene objects continue onto imported and captured frames.
Frame overrides replace an entire object until reset; duplicates receive local,
independent copies. Explicit shared-default edits change the definition; ordinary
edits, deletion or Frame conversion affect the current frame. Direct canvas
handles offer selection, drag, opposite-corner resize and rotation in Arrange
mode, with visible alignment guides and precise numeric alternatives. Paint mode
edits only the frame mask. Each completed gesture is one composition undo step;
Escape and pointer cancellation restore its starting state. Text and the asset
shelf remain later increments. Soundtrack currently means one imported timed clip per scene.
See the integrated editor spec and ADR-0001 for the approved direction.
