const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const root = path.resolve(__dirname, "..");

const chromeCandidates = ["google-chrome", "chromium", "chromium-browser"];

function isExecutable(candidate) {
  try {
    execFileSync(candidate, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function findChrome() {
  // An explicitly configured CHROME_BIN must be honoured or reported; silently
  // falling back to a different browser would render with the wrong binary.
  if (process.env.CHROME_BIN) {
    if (!isExecutable(process.env.CHROME_BIN)) {
      throw new Error(
        `CHROME_BIN is set to "${process.env.CHROME_BIN}" but that file is not executable.`
      );
    }
    return process.env.CHROME_BIN;
  }

  for (const candidate of chromeCandidates) {
    if (isExecutable(candidate)) {
      return candidate;
    }
  }

  throw new Error("Could not find Chrome. Set CHROME_BIN to a Chrome or Chromium executable.");
}

const outputs = [
  {
    html: "store-assets/screenshot-demo.html",
    png: "store-assets/screenshot-demo-1280x800.png",
    width: 1280,
    height: 800
  },
  {
    html: "store-assets/small-promo-tile.html",
    png: "store-assets/small-promo-tile-440x280.png",
    width: 440,
    height: 280
  }
];

// Verify every input page before rendering any of them, so a missing page
// cannot leave earlier outputs regenerated while later ones stay stale.
for (const output of outputs) {
  if (!fs.existsSync(path.join(root, output.html))) {
    throw new Error(`Store asset page not found: ${output.html}`);
  }
}

const chrome = findChrome();

for (const output of outputs) {
  const htmlPath = path.join(root, output.html);
  const pngPath = path.join(root, output.png);
  const newPngPath = pngPath.replace(/\.png$/, ".new.png");

  fs.mkdirSync(path.dirname(pngPath), { recursive: true });
  fs.rmSync(newPngPath, { force: true });

  execFileSync(
    chrome,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--window-size=${output.width},${output.height}`,
      `--screenshot=${newPngPath}`,
      pathToFileURL(htmlPath).href
    ],
    {
      stdio: "inherit"
    }
  );

  const png = fs.existsSync(newPngPath) ? fs.statSync(newPngPath) : null;

  if (!png || png.size === 0) {
    throw new Error(`Chrome did not produce ${output.png} (missing or empty).`);
  }
  fs.renameSync(newPngPath, pngPath);
}
