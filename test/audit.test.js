const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { describe, test } = require("node:test");
const vm = require("vm");
const { Server: WebSocketServer } = require("ws");

const repoRoot = path.resolve(__dirname, "..");

function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "extension-template-audit-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeJson(dir, name, value) {
  fs.writeFileSync(path.join(dir, name), JSON.stringify(value, null, 2));
}

function runNode(scriptPath, options = {}) {
  const env = { ...process.env, ...(options.env || {}) };
  for (const key of options.removeEnv || []) {
    delete env[key];
  }
  return spawnSync(process.execPath, [scriptPath], { encoding: "utf8", env });
}

function copyScript(fixtureDir, name) {
  const scriptsDir = path.join(fixtureDir, "scripts");
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.copyFileSync(path.join(repoRoot, "scripts", name), path.join(scriptsDir, name));
  return path.join(scriptsDir, name);
}

function hasZip() {
  return spawnSync("zip", ["--version"], { stdio: "ignore" }).status === 0;
}

describe("build-extension-zip", () => {
  function buildFixture(
    t,
    {
      name = "my-ext",
      pkgVersion = "1.2.3",
      manifestVersion = "1.2.3",
      src = true,
      srcAsFile = false
    } = {}
  ) {
    const dir = makeTempDir(t);
    const script = copyScript(dir, "build-extension-zip.js");
    writeJson(dir, "package.json", { name, version: pkgVersion });
    writeJson(dir, "manifest.json", { version: manifestVersion });
    fs.mkdirSync(path.join(dir, "icons"), { recursive: true });
    fs.writeFileSync(path.join(dir, "icons", "icon16.png"), "png");
    if (srcAsFile) {
      fs.writeFileSync(path.join(dir, "src"), "// fixture file");
    } else if (src) {
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.writeFileSync(path.join(dir, "src", "sw.js"), "// fixture");
    }
    return { dir, script };
  }

  test("rejects a package/manifest version mismatch", (t) => {
    const { script } = buildFixture(t, { manifestVersion: "9.9.9" });
    const result = runNode(script);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Version mismatch/);
  });

  for (const version of ["1.0.0-beta.1", "01.2.3", "1.02.3", "0.0.0"]) {
    test(`rejects version ${version}, which Chrome cannot accept`, (t) => {
      const { script } = buildFixture(t, { pkgVersion: version, manifestVersion: version });
      const result = runNode(script);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /not a valid Chrome extension version/);
    });
  }

  test("rejects a missing packaged directory instead of warning", (t) => {
    const { dir, script } = buildFixture(t, { src: false });
    const result = runNode(script);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /src is missing/);
    assert.equal(fs.existsSync(path.join(dir, "dist")), false);
  });

  test("rejects a packaged entry with the wrong type", (t) => {
    const { dir, script } = buildFixture(t, { srcAsFile: true });
    const result = runNode(script);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /src must be a directory/);
    assert.equal(fs.existsSync(path.join(dir, "dist")), false);
  });

  for (const [resource, manifest] of [
    ["worker", { background: { service_worker: "src/missing.js" } }],
    ["stylesheet", { content_scripts: [{ css: ["src/missing.css"] }] }],
    ["icon", { icons: { 16: "icons/missing.png" } }],
    ["action icon", { action: { default_icon: "icons/missing.png" } }],
    ["unpackaged file", { action: { default_popup: "package.json" } }]
  ]) {
    test(`rejects a missing or unpackaged ${resource}`, (t) => {
      const { dir, script } = buildFixture(t);
      writeJson(dir, "manifest.json", { version: "1.2.3", ...manifest });
      const result = runNode(script);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Manifest resource is missing/);
      assert.equal(fs.existsSync(path.join(dir, "dist")), false);
    });
  }

  test("builds the package with matching versions", (t) => {
    if (!hasZip()) {
      t.skip("zip is not available");
      return;
    }
    const { dir, script } = buildFixture(t);
    const result = runNode(script);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.existsSync(path.join(dir, "dist", "my-ext-1.2.3.zip")), true);
  });

  test("uses the unscoped name for scoped package names", (t) => {
    if (!hasZip()) {
      t.skip("zip is not available");
      return;
    }
    const { dir, script } = buildFixture(t, { name: "@scope/my-ext" });
    const result = runNode(script);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.existsSync(path.join(dir, "dist", "my-ext-1.2.3.zip")), true);
  });
});

describe("render-store-assets", () => {
  const isWindows = process.platform === "win32";

  function writeStubChrome(filePath, logPath, writesPng) {
    const lines = ["#!/bin/sh", `echo "$@" >> "${logPath}"`];
    if (writesPng) {
      lines.push(
        `for a in "$@"; do case "$a" in --screenshot=*) printf "PNGDATA" > "\${a#--screenshot=}";; esac; done`
      );
    }
    lines.push("exit 0", "");
    fs.writeFileSync(filePath, lines.join("\n"));
    fs.chmodSync(filePath, 0o755);
  }

  function renderFixture(t, { missingHtml = false, missingSecondHtml = false } = {}) {
    const dir = makeTempDir(t);
    const script = copyScript(dir, "render-store-assets.js");
    const assetsDir = path.join(dir, "store-assets");
    fs.mkdirSync(assetsDir, { recursive: true });
    if (!missingHtml) {
      fs.writeFileSync(path.join(assetsDir, "screenshot-demo.html"), "<html></html>");
    }
    if (!missingSecondHtml) {
      fs.writeFileSync(path.join(assetsDir, "small-promo-tile.html"), "<html></html>");
    }
    const binDir = path.join(dir, "bin");
    fs.mkdirSync(binDir, { recursive: true });
    const logPath = path.join(dir, "chrome.log");
    return { dir, script, assetsDir, binDir, logPath };
  }

  test("fails fast on an invalid CHROME_BIN instead of falling back", (t) => {
    if (isWindows) return t.skip("shell stub requires POSIX");
    const { script, binDir, logPath } = renderFixture(t);
    writeStubChrome(path.join(binDir, "google-chrome"), logPath, true);
    const result = runNode(script, {
      env: {
        CHROME_BIN: "/nonexistent/chrome",
        PATH: `${binDir}${path.delimiter}${process.env.PATH}`
      }
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /CHROME_BIN/);
    assert.equal(fs.existsSync(logPath), false);
  });

  test("fails when a store asset page is missing", (t) => {
    if (isWindows) return t.skip("shell stub requires POSIX");
    const { script, binDir, logPath } = renderFixture(t, { missingHtml: true });
    const stub = path.join(binDir, "fake-chrome");
    writeStubChrome(stub, logPath, true);
    const result = runNode(script, { env: { CHROME_BIN: stub } });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Store asset page not found/);
    // The --version discovery probe may run, but no render may be attempted.
    const log = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : "";
    assert.equal(log.includes("--screenshot="), false);
  });

  test("fails before rendering any asset when a later page is missing", (t) => {
    if (isWindows) return t.skip("shell stub requires POSIX");
    const { script, assetsDir, binDir, logPath } = renderFixture(t, { missingSecondHtml: true });
    const stub = path.join(binDir, "fake-chrome");
    writeStubChrome(stub, logPath, true);
    const result = runNode(script, { env: { CHROME_BIN: stub } });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Store asset page not found: store-assets\/small-promo-tile\.html/);
    assert.equal(fs.existsSync(path.join(assetsDir, "screenshot-demo-1280x800.png")), false);
    const log = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : "";
    assert.equal(log.includes("--screenshot="), false);
  });

  test("fails when Chrome produces no output and keeps the previous image", (t) => {
    if (isWindows) return t.skip("shell stub requires POSIX");
    const { script, assetsDir, binDir, logPath } = renderFixture(t);
    const previous = path.join(assetsDir, "screenshot-demo-1280x800.png");
    fs.writeFileSync(previous, "PREVIOUS");
    const stub = path.join(binDir, "noop-chrome");
    writeStubChrome(stub, logPath, false);
    const result = runNode(script, { env: { CHROME_BIN: stub } });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /did not produce/);
    assert.equal(fs.readFileSync(previous, "utf8"), "PREVIOUS");
  });

  test("renders both assets with a working Chrome", (t) => {
    if (isWindows) return t.skip("shell stub requires POSIX");
    const { script, assetsDir, binDir, logPath } = renderFixture(t);
    const stub = path.join(binDir, "fake-chrome");
    writeStubChrome(stub, logPath, true);
    const result = runNode(script, { env: { CHROME_BIN: stub } });
    assert.equal(result.status, 0, result.stderr);
    for (const png of ["screenshot-demo-1280x800.png", "small-promo-tile-440x280.png"]) {
      assert.equal(fs.statSync(path.join(assetsDir, png)).size > 0, true, png);
    }
  });

  test("finds Chrome on PATH without a which binary", (t) => {
    if (isWindows) return t.skip("shell stub requires POSIX");
    const { script, binDir, logPath } = renderFixture(t);
    writeStubChrome(path.join(binDir, "google-chrome"), logPath, true);
    const result = runNode(script, {
      env: { PATH: binDir },
      removeEnv: ["CHROME_BIN"]
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.existsSync(logPath), true);
  });
});

describe("reload-extension", () => {
  const reloadScript = path.join(repoRoot, "scripts", "reload-extension.js");

  async function startMockCdp(t, evaluateResponder) {
    const expressions = [];
    const sockets = new Set();
    const protocol = fs.readFileSync(
      path.join(path.dirname(require.resolve("chrome-remote-interface")), "lib", "protocol.json"),
      "utf8"
    );
    const server = http.createServer((req, res) => {
      if (req.url.startsWith("/json/new")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ id: "TARGET123", type: "page" }));
      } else if (req.url.startsWith("/json/list")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify([
            {
              id: "TARGET123",
              type: "page",
              webSocketDebuggerUrl: `ws://127.0.0.1:${server.address().port}/devtools/page/TARGET123`
            }
          ])
        );
      } else if (req.url.startsWith("/json/protocol")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(protocol);
      } else if (req.url.startsWith("/json/close/")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end("{}");
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    const wss = new WebSocketServer({ server });
    wss.on("connection", (socket) => {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
      socket.on("message", (data) => {
        const message = JSON.parse(data.toString());
        if (message.method === "Runtime.evaluate") {
          expressions.push(message.params.expression);
          socket.send(
            JSON.stringify({
              id: message.id,
              result: evaluateResponder(expressions.length)
            })
          );
        } else {
          socket.send(JSON.stringify({ id: message.id, result: {} }));
        }
      });
    });
    t.after(() => {
      for (const socket of sockets) {
        socket.terminate();
      }
      wss.close();
      server.close();
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    return { expressions, port: server.address().port };
  }

  function runReloadAgainstMock(port, env = {}) {
    return new Promise((resolve) => {
      const child = spawn(process.execPath, [reloadScript], {
        env: {
          ...process.env,
          CDP_PORT: String(port),
          EXTENSION_NAME: "",
          NO_PROXY: "127.0.0.1,localhost",
          no_proxy: "127.0.0.1,localhost",
          ...env
        },
        stdio: ["ignore", "pipe", "pipe"]
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (data) => {
        stdout += data;
      });
      child.stderr.on("data", (data) => {
        stderr += data;
      });
      const killTimer = setTimeout(() => child.kill("SIGKILL"), 20000);
      child.on("close", (code) => {
        clearTimeout(killTimer);
        resolve({ exitCode: code, stdout, stderr });
      });
    });
  }

  test("rejects a non-numeric CDP_PORT", () => {
    const result = runNode(reloadScript, { env: { CDP_PORT: "abc" } });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /CDP_PORT must be a number/);
  });

  test("rejects an out-of-range CDP_PORT", () => {
    const result = runNode(reloadScript, { env: { CDP_PORT: "99999" } });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /CDP_PORT must be an integer between 1 and 65535/);
  });

  test("rejects a negative LOAD_DELAY_MS", () => {
    const result = runNode(reloadScript, { env: { LOAD_DELAY_MS: "-5" } });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /LOAD_DELAY_MS must be 0 or greater/);
  });

  test("closes the created target when the CDP connection fails", async (t) => {
    const requests = [];
    const server = http.createServer((req, res) => {
      requests.push(`${req.method} ${req.url}`);
      if (req.url.startsWith("/json/new")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ id: "TARGET123", type: "page" }));
      } else if (req.url.startsWith("/json/close/")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end("{}");
      } else if (req.url.startsWith("/json/list")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end("[]");
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    t.after(() => server.close());
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

    const exitCode = await new Promise((resolve) => {
      const child = spawn(process.execPath, [reloadScript], {
        env: {
          ...process.env,
          CDP_PORT: String(server.address().port),
          NO_PROXY: "127.0.0.1,localhost",
          no_proxy: "127.0.0.1,localhost"
        },
        stdio: "ignore"
      });
      const killTimer = setTimeout(() => child.kill("SIGKILL"), 20000);
      child.on("close", (code) => {
        clearTimeout(killTimer);
        resolve(code);
      });
    });

    assert.notEqual(exitCode, 0);
    assert.equal(requests.includes("GET /json/close/TARGET123"), true, requests.join(", "));
  });

  test("rejects a create-target response without a target id", async (t) => {
    const requests = [];
    const server = http.createServer((req, res) => {
      requests.push(`${req.method} ${req.url}`);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(req.url.startsWith("/json/list") ? "[]" : "{}");
    });
    t.after(() => server.close());
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

    const { exitCode, stderr } = await new Promise((resolve) => {
      const child = spawn(process.execPath, [reloadScript], {
        env: {
          ...process.env,
          CDP_PORT: String(server.address().port),
          NO_PROXY: "127.0.0.1,localhost",
          no_proxy: "127.0.0.1,localhost"
        },
        stdio: ["ignore", "pipe", "pipe"]
      });
      let stderr = "";
      child.stderr.on("data", (data) => {
        stderr += data;
      });
      const killTimer = setTimeout(() => child.kill("SIGKILL"), 20000);
      child.on("close", (code) => {
        clearTimeout(killTimer);
        resolve({ exitCode: code, stderr });
      });
    });

    assert.notEqual(exitCode, 0);
    assert.match(stderr, /did not include a target id/);
    // The script must not fall back to some other tab or close a bogus target.
    assert.equal(
      requests.some((request) => request.includes("/json/list")),
      false,
      requests.join(", ")
    );
    assert.equal(
      requests.some((request) => request.includes("/json/close/")),
      false,
      requests.join(", ")
    );
  });

  test("polls the extensions page until the reload succeeds", async (t) => {
    const { expressions, port } = await startMockCdp(t, (count) =>
      count < 3
        ? { result: { type: "object", value: { ok: false, reason: "extension not found" } } }
        : {
            result: {
              type: "object",
              value: {
                ok: true,
                id: "EXT123",
                name: "Browser Extension Template",
                version: "0.1.0"
              }
            }
          }
    );

    const { exitCode, stdout, stderr } = await runReloadAgainstMock(port, {
      LOAD_DELAY_MS: "5000",
      RELOAD_DELAY_MS: "0"
    });

    assert.equal(exitCode, 0, stderr);
    assert.equal(expressions.length, 3);
    const { name } = JSON.parse(fs.readFileSync(path.join(repoRoot, "manifest.json"), "utf8"));
    assert.equal(expressions[0].includes(JSON.stringify(name)), true);
    const reported = JSON.parse(stdout);
    assert.equal(reported.ok, true);
    assert.equal(reported.id, "EXT123");
  });

  test("surfaces page exception descriptions after retrying", async (t) => {
    const { expressions, port } = await startMockCdp(t, () => ({
      exceptionDetails: {
        text: "Uncaught",
        exception: { description: "ReferenceError: boom is not defined" }
      }
    }));

    const { exitCode, stderr } = await runReloadAgainstMock(port, {
      LOAD_DELAY_MS: "600",
      RELOAD_DELAY_MS: "0"
    });

    assert.notEqual(exitCode, 0);
    assert.match(stderr, /ReferenceError: boom is not defined/);
    assert.equal(expressions.length >= 2, true, `evaluations: ${expressions.length}`);
  });
});

describe("src/sw.js marker toggle", () => {
  function loadToggle() {
    let clickListener = null;
    let injectedFunc = null;
    const chromeStub = {
      action: {
        onClicked: {
          addListener(fn) {
            clickListener = fn;
          }
        }
      },
      scripting: {
        async executeScript(options) {
          injectedFunc = options.func;
        }
      }
    };
    const code = fs.readFileSync(path.join(repoRoot, "src", "sw.js"), "utf8");
    vm.runInNewContext(code, { chrome: chromeStub, console });

    const elements = [];
    function makeElement(tag) {
      return {
        tagName: tag.toUpperCase(),
        id: "",
        dataset: {},
        style: {},
        textContent: "",
        removed: false,
        get isConnected() {
          return elements.includes(this);
        },
        remove() {
          this.removed = true;
          const index = elements.indexOf(this);
          if (index >= 0) elements.splice(index, 1);
        }
      };
    }
    const documentStub = {
      getElementById(id) {
        return elements.find((el) => el.id === id) || null;
      },
      createElement: makeElement,
      documentElement: {
        append(el) {
          elements.push(el);
        }
      }
    };

    async function click(id = 1) {
      injectedFunc = null;
      await clickListener({ id });
      if (!injectedFunc) return false;
      const run = new Function("document", `return (${injectedFunc.toString()})()`);
      run(documentStub);
      return true;
    }

    return { click, elements, makeElement };
  }

  test("toggles the marker on an empty page", async () => {
    const { click, elements } = loadToggle();
    await click();
    assert.equal(elements.length, 1);
    assert.match(elements[0].textContent, /Browser Extension Template is running/);
    await click();
    assert.equal(elements.length, 0);
  });

  test("never removes a page element that shares the marker id", async () => {
    const { click, elements, makeElement } = loadToggle();
    const pageElement = makeElement("aside");
    pageElement.id = "browser-extension-template-marker";
    pageElement.textContent = "page content";
    elements.push(pageElement);

    await click();
    assert.equal(pageElement.removed, false);
    assert.equal(elements.includes(pageElement), true);
    assert.equal(elements.length, 2);

    await click();
    assert.equal(pageElement.removed, false);
    assert.deepEqual(elements, [pageElement]);
  });

  test("leaves page-owned copies of the marker intact", async () => {
    const { click, elements, makeElement } = loadToggle();
    const copy = makeElement("aside");
    copy.id = "browser-extension-template-marker";
    copy.dataset.browserExtensionTemplateMarker = "true";
    elements.push(copy);
    await click();
    assert.equal(elements.length, 2);
    assert.notEqual(elements[1].id, copy.id);
    await click();
    assert.deepEqual(elements, [copy]);
    assert.equal(copy.removed, false);
  });

  test("recreates a marker removed by page navigation", async () => {
    const { click, elements } = loadToggle();
    await click();
    const first = elements[0];
    first.remove();
    await click();
    assert.equal(elements.length, 1);
    assert.notEqual(elements[0], first);
    await click();
    assert.equal(elements.length, 0);
  });

  test("does not inject into TAB_ID_NONE", async () => {
    const { click } = loadToggle();
    assert.equal(await click(-1), false);
    assert.equal(await click(0), true);
  });
});
