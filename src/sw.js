function toggleTemplateMarker() {
  const markerId = "browser-extension-template-marker";

  // The isolated world's document wrapper survives worker restarts. Page DOM
  // attributes (including a clone of our marker) are not proof of ownership.
  const key = Symbol.for(markerId);
  const previous = document[key];

  if (previous?.isConnected) {
    previous.remove();
    delete document[key];
    return;
  }

  const marker = document.createElement("aside");
  if (!document.getElementById(markerId)) marker.id = markerId;
  marker.dataset.browserExtensionTemplateMarker = "true";
  marker.textContent = "Browser Extension Template is running";
  Object.assign(marker.style, {
    background: "#2563eb",
    border: "1px solid #93c5fd",
    borderRadius: "8px",
    bottom: "16px",
    boxShadow: "0 8px 24px rgb(15 23 42 / 30%)",
    color: "#ffffff",
    font: "600 14px/1.4 system-ui, sans-serif",
    padding: "12px 16px",
    position: "fixed",
    right: "16px",
    zIndex: "2147483647"
  });
  document.documentElement.append(marker);
  document[key] = marker;
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!Number.isInteger(tab.id) || tab.id < 0) {
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: toggleTemplateMarker
    });
  } catch (error) {
    console.warn("The template marker cannot run on this page.", error);
  }
});
