# Store packaging

The upload archive contains the extension runtime.

## Sub-features

- `archive-worker` ships the service worker.
- `archive-icons` retains icon files.

## How to get to it (user POV)

Run `npm run build:zip`.

## Driving it with the CLI

Preconditions: Start with the customized copy.

- **Extract.** Run `unzip -t dist/sample-marker-1.2.3.zip`. Extract into `unpacked`. Require `cmp src/sw.js unpacked/src/sw.js` and `diff -r icons unpacked/icons` to exit zero.

## Gotchas

Archive integrity alone does not prove the worker is current.
