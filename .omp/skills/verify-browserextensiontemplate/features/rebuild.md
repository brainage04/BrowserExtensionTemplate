# Worker replacement

Rebuild the same version after an edit.

## Sub-features

- `rebuild-change` updates the service worker.
- `rebuild-compare` checks the packaged bytes.

## How to get to it (user POV)

Edit `src/sw.js` and repeat the packaging command.

## Driving it with the CLI

Preconditions: Keep the first ZIP in place.

- **Repackage.** Run `npm run build:zip` again. Require `unzip -p dist/sample-marker-1.2.3.zip src/sw.js | cmp src/sw.js -` to exit zero.

## Gotchas

The ZIP comparison checks bytes. Use `skill://verify-browserextensiontemplate/features/marker.md` to check the running extension.
