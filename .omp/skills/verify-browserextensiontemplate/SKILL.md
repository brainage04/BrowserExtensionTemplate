---
name: verify-browserextensiontemplate
description: Verify BrowserExtensionTemplate packaging and the toolbar marker toggle in headless Chromium.
---

# BrowserExtensionTemplate verification

## Doctor

From a fresh checkout run `command -v npm zip unzip jq`, `test -r scripts/build-extension-zip.js && test ! -e verify-proof` and `nomad-heavy --status`. Require an eligible node with Nix. Repeat after failure.

## Launch

```bash
root=~/agent-work/"${TASK:?set TASK to the task name}"/verify/BrowserExtensionTemplate
mkdir -p "$root"
proof=$(mktemp -d "$root/marker-identity-archive-rebuild.XXXXXX")
.omp/skills/verify-browserextensiontemplate/drive >"$proof/run.log" 2>&1 &&
nomad-heavy --mem 2G --checkout "$PWD" --fetch verify-proof -- nix shell nixpkgs#chromium -c .omp/skills/verify-browserextensiontemplate/marker >"$proof/marker.log" 2>&1
```

Look for `Built dist/sample-marker-1.2.3.zip` in the trace.

## Drive

The helper copies runtime files and the real ZIP builder to scratch. It gives the sample project a new name and rebuilds after editing the worker. Read `skill://verify-browserextensiontemplate/features/README.md` for individual checks.

## Evidence

Require exit zero, the manifest predicate `true`, successful archive checks and `Rebuilt marker matches source`. Check `Verified marker toggle` in `marker.log`. Inspect `visible.png` and `removed.png` for the same heading with and without the marker.

## Cleanup

The helpers remove the sample project, builds and temporary Playwright installation and close Chromium. Move the snapshots with `mv verify-proof "$proof/"`. Confirm `test -s "$proof/run.log" && test -s "$proof/verify-proof/removed.aria"`.
