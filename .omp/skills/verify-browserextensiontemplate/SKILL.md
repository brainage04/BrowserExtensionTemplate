---
name: verify-browserextensiontemplate
description: Verify BrowserExtensionTemplate packaging and check the marker toggle in an isolated browser with toolbar access.
---

# BrowserExtensionTemplate verification

## Doctor

From the root run `command -v npm zip unzip jq` and `test -r scripts/build-extension-zip.js`. Repeat after failure.

## Launch

```bash
root=~/agent-work/"${TASK:?set TASK to the task name}"/verify/BrowserExtensionTemplate
mkdir -p "$root"
proof=$(mktemp -d "$root/identity-archive-rebuild.XXXXXX")
.omp/skills/verify-browserextensiontemplate/drive >"$proof/run.log" 2>&1
```

Look for `Built dist/sample-marker-1.2.3.zip` in the trace.

## Drive

The helper copies runtime files and the real ZIP builder to scratch. It gives the sample project a new name and rebuilds after editing the worker. Read `skill://verify-browserextensiontemplate/features/README.md` for individual checks.

## Evidence

Require exit zero, the manifest predicate `true`, successful archive checks and `Rebuilt marker matches source`. This verifies release packaging only. For runtime changes, use `skill://verify-browserextensiontemplate/features/marker.md` and report toolbar access separately.

## Cleanup

The trap removes the sample project and both builds. Confirm `test -s "$proof/run.log"`.
