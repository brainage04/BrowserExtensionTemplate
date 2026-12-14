# Page marker

Click the extension action twice to show and remove the marker without changing pages.

## Sub-features

- `marker-show` adds the message to the current page.
- `marker-remove` removes it on the next click.

## How to get to it (user POV)

Load the unpacked template and open a regular web page. Choose **Toggle the template marker** in the toolbar.

## Driving it with Chromium

Preconditions: Run Launch. The helper loads the original unpacked extension into a fresh profile and serves a synthetic page at `http://127.0.0.1/`.

- **Show.** Click **Toggle the template marker**. Require an aside named by the text `Browser Extension Template is running` and save a page screenshot.
- **Remove.** Repeat the action on the same tab. Require the original page heading and zero matches for `#browser-extension-template-marker`. Save a second screenshot beside the first under `$proof`.

## Gotchas

Send `Extensions.triggerAction` from the browser session with the `tab` target ID. A page session returns `Method not allowed`. A page target ID is not a tab ID.
