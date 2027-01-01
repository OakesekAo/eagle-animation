# Issue tracker

Use GitHub Issues in `OakesekAo/eagle-animation`. The parent spec and each
independently verifiable feature are separate issues. External pull requests are
not an incoming request surface.

Prefer the configured GitHub connector. If unavailable, use `gh` or GitHub's
authenticated REST API with the existing Git credential manager. Keep credentials
out of output, scripts, commits and issue bodies.

Read the complete issue and comments before implementation. Check existing issues
by title before creating one. Record the published issue URLs in
`docs/plans/integrated-editor.md`.

Use native sub-issues for parent relationships and native blocked-by relationships
for dependencies. Include readable dependency references in the issue body for
portability. Work only on issues whose blockers are complete.

Feature branches start at `household`; PRs target `household` in this fork.
Closing keywords refer only to the implemented child issue. Keep the parent spec
open until all its required work passes acceptance.

Use focused `contribute/*` branches for proposed upstream PRs. Opening a fork PR
does not deploy to the household service.
