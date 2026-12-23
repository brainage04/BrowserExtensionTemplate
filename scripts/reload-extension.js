const CDP = require("chrome-remote-interface");
const manifest = require("../manifest.json");

function envNumber(name, fallback) {
  const raw = process.env[name];

  if (raw === undefined || raw === "") {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a number, got "${raw}".`);
  }

  return value;
}

const PORT = envNumber("CDP_PORT", 9222);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error(
    `CDP_PORT must be an integer between 1 and 65535, got "${process.env.CDP_PORT}".`
  );
}

const EXTENSION_ID = process.env.EXTENSION_ID || "";
const EXTENSION_NAME = process.env.EXTENSION_NAME || manifest.name;
const LOAD_DELAY_MS = envNumber("LOAD_DELAY_MS", 1200);

if (LOAD_DELAY_MS < 0) {
  throw new Error(`LOAD_DELAY_MS must be 0 or greater, got "${process.env.LOAD_DELAY_MS}".`);
}

const RELOAD_DELAY_MS = envNumber("RELOAD_DELAY_MS", 1000);

if (RELOAD_DELAY_MS < 0) {
  throw new Error(`RELOAD_DELAY_MS must be 0 or greater, got "${process.env.RELOAD_DELAY_MS}".`);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function createTarget(url) {
  const response = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, {
    method: "PUT"
  });

  if (!response.ok) {
    throw new Error(`Failed to create Chrome target: ${response.status} ${response.statusText}`);
  }

  const target = await response.json();

  // Without a target id the CDP client would fall back to selecting some
  // other tab, and cleanup would close a target that was never created.
  if (!target || typeof target.id !== "string" || target.id === "") {
    throw new Error("Failed to create Chrome target: response did not include a target id.");
  }

  return target;
}

async function closeTarget(id) {
  await fetch(`http://127.0.0.1:${PORT}/json/close/${encodeURIComponent(id)}`).catch(() => {});
}

async function evaluate(Runtime, expression) {
  const result = await Runtime.evaluate({
    expression,
    awaitPromise: true,
    returnByValue: true
  });

  if (result.exceptionDetails) {
    const detail =
      (result.exceptionDetails.exception && result.exceptionDetails.exception.description) ||
      result.exceptionDetails.text ||
      "Runtime evaluation failed.";
    throw new Error(detail);
  }

  return result.result.value;
}

function pageCallExpression(fn, args) {
  const serializedArgs = args
    .map((arg) => (arg === undefined ? "undefined" : JSON.stringify(arg)))
    .join(",");
  return `(${fn.toString()})(${serializedArgs})`;
}

async function runInPage(Runtime, fn, ...args) {
  return evaluate(Runtime, pageCallExpression(fn, args));
}

function reloadExtensionInPage(extensionId, extensionName) {
  const manager = document.querySelector("extensions-manager");
  const list = manager?.shadowRoot?.querySelector("extensions-item-list");
  const items = Array.from(list?.shadowRoot?.querySelectorAll("extensions-item") || []);
  const item = items.find((candidate) => {
    const id = candidate.getAttribute("id") || candidate.id || "";
    const name = candidate.shadowRoot?.querySelector("#name")?.innerText || "";

    return extensionId ? id === extensionId : name === extensionName;
  });

  if (!item) {
    return {
      ok: false,
      reason: "extension not found",
      available: items.map((candidate) => ({
        id: candidate.getAttribute("id") || candidate.id || "",
        name: candidate.shadowRoot?.querySelector("#name")?.innerText || "",
        version: candidate.shadowRoot?.querySelector("#version")?.innerText || ""
      }))
    };
  }

  const button = item.shadowRoot?.querySelector("#dev-reload-button");

  if (!button) {
    return {
      ok: false,
      reason: "reload button not found",
      id: item.getAttribute("id") || item.id || "",
      name: item.shadowRoot?.querySelector("#name")?.innerText || ""
    };
  }

  button.click();

  return {
    ok: true,
    id: item.getAttribute("id") || item.id || "",
    name: item.shadowRoot?.querySelector("#name")?.innerText || "",
    version: item.shadowRoot?.querySelector("#version")?.innerText || ""
  };
}

async function main() {
  const target = await createTarget("chrome://extensions/?developer=true");
  let client;

  try {
    client = await CDP({
      port: PORT,
      target: target.id
    });

    const { Page, Runtime } = client;
    await Promise.all([Page.enable(), Runtime.enable()]);

    // The extensions page renders its shadow DOM asynchronously, so poll
    // until the reload succeeds or the load budget runs out instead of
    // evaluating once after a fixed delay. Evaluation can also throw while
    // the page is still navigating; treat that as retryable too.
    const deadline = Date.now() + LOAD_DELAY_MS;
    let reloadResult = null;
    let lastError = null;

    for (;;) {
      try {
        reloadResult = await runInPage(
          Runtime,
          reloadExtensionInPage,
          EXTENSION_ID,
          EXTENSION_NAME
        );
        lastError = null;
      } catch (error) {
        lastError = error;
        reloadResult = null;
      }

      if (reloadResult?.ok || Date.now() >= deadline) {
        break;
      }

      await delay(Math.min(250, deadline - Date.now()));
    }

    if (lastError) {
      throw lastError;
    }

    if (!reloadResult?.ok) {
      console.error(JSON.stringify(reloadResult, null, 2));
      process.exitCode = 1;
      return;
    }

    await delay(RELOAD_DELAY_MS);
    console.log(JSON.stringify(reloadResult, null, 2));
  } finally {
    if (client) {
      await client.close();
    }
    await closeTarget(target.id);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
