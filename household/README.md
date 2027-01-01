# Household Eagle fork

This fork keeps capture, frame editing, graphics and audio in one app.
It retains Eagle Animation's GPL-3.0 license and attribution.

## Branches and upstream updates

- `master`: upstream baseline; keep household work off this branch.
- `household`: integrated household app, including the existing tested extension.
- `feature/<name>`: focused work branched from `household`, reviewed back into it.
- `contribute/<name>`: a small, independently useful change based on current
  upstream, suitable for proposing to the original project.
- `upstream`: https://github.com/brick-a-brack/eagle-animation.git
- `origin`: https://github.com/OakesekAo/eagle-animation.git

Feature delivery follows [the integrated editor spec](../docs/specs/integrated-editor.md)
and [the issue plan](../docs/plans/integrated-editor.md). Each implementation
starts from one issue in a fresh context and targets this fork's `household`
branch after behavior tests and separate standards/spec review.

Update deliberately:

```sh
git fetch upstream
git switch household
git merge upstream/master
```

Resolve conflicts, run the production web build and relevant acceptance checks,
then review and push. Upstream merges do not automatically deploy. In particular,
exercise project compatibility, camera capture, import ordering, editing,
preview/export parity and shared/archive restoration after updates.

Keep upstream contribution PRs independent of household hosting assumptions.
Preserve upstream authorship when reusing branch work; review incomplete
experiments rather than merging them wholesale. Polished features can be
proposed upstream when useful; no upstream PR has been submitted by this setup.

## Imported baseline

The app files were copied from the previously deployed household extension,
research repository application revision `4905c254f009e292960ddb58979b6f6a16fdcc5c`
(documentation followed at `7adb752`). Twelve app files differ from upstream
baseline `fa367b9da60412cde5f6413b08dec6c43c678632`.

Existing additions cover ordered directory/multiple-image import, chroma key,
raster masks, background/PNG compositing, portable archives, and shared snapshot
controls. These are experimental raster effects, not the editable layer/audio
features proposed in [ROADMAP.md](ROADMAP.md).

Private deployment scripts, addresses, credentials, household projects and test
media are not copied into this fork. The original research repository retains
deployment history and rollback records.

## Optional shared-storage server

The companion Python server provides the snapshot and confined folder-import
APIs used by the extension. Run Python 3.10 or newer after installing the app's
dependencies and building:

```sh
npm ci
npm run build:web
python household/serve-trial.py --webroot out/web --store /path/to/projects --image-root /path/to/images --allowed-host animation.example
```

It listens on loopback port 8765. Configure your private HTTPS proxy separately.
Only localhost and explicitly allowed proxy hostnames are accepted. The server
provides a common snapshot shelf, not individual account isolation or concurrent
collaboration. Do not expose it as a public multi-user service.

`--image-root` is optional and limits server-folder browsing to that directory.
The host allowlist is configurable in this fork instead of containing the
original deployment's hostname. Existing deployment configuration must supply
its proxy hostname when upgrading to this server.

Run storage tests with:

```sh
python household/test-server.py
```

App source retains the deployed pixels and behavior. Moving it into this fork
does not change the running installation. Feature releases require separate
build, acceptance and deployment steps.


## Background placement

In **Effects & project files**, choose a background and select **Stretch**
(legacy appearance), **Fit** (contain with background-colour margins), or
**Fill** (cover with cropping). Zoom scales that result; horizontal/vertical
position chooses its alignment from 0 (left/top) to 1 (right/bottom).
**Reset background placement** restores centred placement and 1x zoom while
retaining your sizing choice.

**Apply to this frame** saves an independent set of applied effects. **Apply to
all scene frames** copies the selected settings to existing frames while keeping
each frame's own mask and original image. Untouched scene defaults remain
unchanged. Duplicates copy the applied state independently; holds repeat it.
Changes support timeline undo/redo and survive reload, portable ZIP and shared
snapshot restore. Normal frame/movie exports use the applied composite.

Browser acceptance uses Python Pillow, Playwright with Edge, and ffmpeg on PATH
(or `EAGLE_FFMPEG`). Build, serve the production app, then run in another terminal:

```sh
npm run build:web
python household/serve-trial.py --port 8876 --store /path/to/test-snapshots
python household/test-background-placement.py
```

Set `EAGLE_PLACEMENT_URL` for another URL and
`EAGLE_PLACEMENT_ARTIFACTS` to retain screenshots, the portable ZIP, frame export
and decoded movie image. Tests use generated nonmusical visual fixtures and a
mobile-sized context; physical camera/phone acceptance remains separate.

## Editable foreground image

In **Effects & project files**, upload a **Foreground image** to add one editable
image above the subject and legacy PNG overlay. Position controls move its
centre; width and height are fractions of the full frame, adjusted independently.
Rotation is clockwise in degrees. Horizontal/vertical flips and opacity work with
transparent pixels. **Reset foreground transform** restores original proportions
at half-frame fit, centred with full opacity. Remove clears the object.

Preview changes are drafts until **Apply to this frame** or **Apply to all scene
frames**. Applied state follows the same independent-frame, duplicate, hold and
timeline undo/redo behavior as backgrounds. Exported frames and movies contain
the applied foreground. The original uploaded bytes and editable transform
survive reload, portable ZIP and shared snapshot restore. Legacy PNG overlays
keep their stretched appearance.

The additive `labEffects.composition` metadata has `version: 1` and one
`foreground` containing an immutable image data URL plus normalized transforms.
This is a single image object, without canvas drag handles, text or multiple
layers; those remain later issues.

Run the browser acceptance against an isolated server/store:

```sh
npm run build:web
python household/serve-trial.py --port 8878 --store /path/to/test-snapshots
python household/test-foreground-object.py
```

Use `EAGLE_FOREGROUND_URL`, `EAGLE_FOREGROUND_ARTIFACTS` and `EAGLE_FFMPEG` to
configure the URL, evidence output and ffmpeg executable. The suite verifies
editor pixels, transforms, duplicate independence, undo/redo, byte-preserving
archives/shared snapshots, mobile layout, PNG export and decoded movie pixels.

## Release behavior checks

The agreed public boundaries are the editor UI, exported media and portable
project restoration. [Given/When/Then scenarios](../scripts/acceptance/release.feature)
describe the behavior exercised by the browser suites. No additional BDD
framework is required. Run the combined release gate after a production build:

```sh
npm run build:web
python household/test-server.py
python scripts/acceptance/release.py
```

The runner creates a separate companion server and disposable snapshot store for
each suite, retaining logs, archives and decoded exports in `.tmp-release-results`.
It covers background placement, foreground transforms, multiple layers, native browser audio,
forced WASM audio fallback and hidden-frame playback. The audio suite also
checks the native FFmpeg argument path. Use `--suite audio` or another suite name
for one regression, and `--artifacts /path/to/evidence` to retain release evidence.
These are desktop Edge and emulated-mobile tests; physical device acceptance
remains a separate milestone. New behavior follows red/green before review.
