function toggleTemplateMarker() {
  const markerId = "browser-extension-template-marker";

  // Only ever remove a marker this function created. A page element that
  // happens to use the same id is page content, not ours to delete.
  const existingMarkers = document.querySelectorAll("[data-browser-extension-template-marker]");

  if (existingMarkers.length > 0) {
    existingMarkers.forEach((existingMarker) => existingMarker.remove());
    return;
  }

  const marker = document.createElement("aside");
  marker.id = markerId;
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
}

chrome.action.onClicked.addListener(async (tab) => {
  if (typeof tab.id !== "number") {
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
