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
