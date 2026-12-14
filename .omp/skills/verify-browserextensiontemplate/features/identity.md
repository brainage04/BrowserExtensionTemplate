# Project identity

Set the store name and version in a template copy.

## Sub-features

- `identity-name` sets the display name.
- `identity-version` keeps both versions equal.

## How to get to it (user POV)

Edit `manifest.json` and `package.json` in the copy.

## Driving it with the CLI

Preconditions: Use the fixture created by Launch.

- **Rename.** Set the package name to `sample-marker` and display name to `Sample Marker`. Run `npm run build:zip`. Check the unpacked manifest for `Sample Marker` and version `1.2.3`.

## Gotchas

The file name uses the package name, not the display name.
