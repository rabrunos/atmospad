import { formatBytes } from "../utils/format.js";
import { escapeHtml } from "../utils/html.js";
import { t } from "../i18n/index.js";

function iconSvg(name) {
  const icons = {
    cloud: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 18H8a5 5 0 1 1 1.1-9.88A6 6 0 0 1 20 11.5 3.5 3.5 0 0 1 17.5 18Z"></path></svg>`,
    upload: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"></path><path d="m7 9 5-5 5 5"></path><path d="M20 16.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2.5"></path></svg>`,
    download: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12"></path><path d="m7 11 5 5 5-5"></path><path d="M20 16.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2.5"></path></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M6 7l1 14h10l1-14"></path><path d="M9 7V4h6v3"></path></svg>`,
    close: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12"></path><path d="M18 6 6 18"></path></svg>`,
    refresh: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 0 1-13.66 5.66"></path><path d="M4 12A8 8 0 0 1 17.66 6.34"></path><path d="M17 2v5h5"></path><path d="M7 22v-5H2"></path></svg>`
  };

  return icons[name] || icons.cloud;
}

function metaText(parts) {
  return parts.filter(Boolean).join(" · ");
}

function operationText(operation) {
  if (!operation) return "";
  return operation.textKey ? t(operation.textKey, operation.textValues) : operation.text || "";
}

export function renderThemeMenu({
  dom,
  activePad,
  cloudImportOpen,
  cloudOperations,
  cloudPadMap,
  cloudState,
  getPadCloudStatus,
  pendingDeletePadId,
  pads
}) {
  dom.themeMenu.innerHTML = "";
  dom.themeButton.textContent = activePad?.manifest.name || t("shell.noPad");

  const title = document.createElement("div");
  title.className = "pad-menu-title";
  title.textContent = t("padMenu.title");
  dom.themeMenu.appendChild(title);

  const list = document.createElement("div");
  list.className = "pad-list";

  if (!pads.length) {
    const empty = document.createElement("div");
    empty.className = "theme-item";
    empty.style.pointerEvents = "none";
    empty.innerHTML = `<span class="pad-name">${escapeHtml(t("padMenu.emptyTitle"))}</span><span class="pad-meta">${escapeHtml(t("padMenu.emptyMeta"))}</span>`;
    list.appendChild(empty);
  } else {
    for (const pad of pads) {
      const item = document.createElement("div");
      const cloudFile = cloudPadMap.get(pad.id);
      const cloudStatus = getPadCloudStatus(pad);
      const operation = cloudOperations.get(pad.id);
      const progressText = operationText(operation);
      const busy = Boolean(operation);
      const hasDeletePanel = pendingDeletePadId === pad.id;
      item.className = `theme-item pad-item${pad.id === activePad?.id ? " active" : ""}${busy ? " syncing" : ""}`;
      item.dataset.padId = pad.id;

      const meta = metaText([
        pad.manifest.creator,
        pad.manifest.version ? `v${pad.manifest.version}` : "",
        pad.manifest.updatedAt || ""
      ]);

      item.innerHTML = `
        <button class="pad-select" type="button" data-pad-id="${escapeHtml(pad.id)}">
          <span class="pad-name">${escapeHtml(pad.manifest.name)}</span>
          <span class="pad-meta">${escapeHtml(meta || t("padMenu.noMetadata"))}</span>
        </button>
        <div class="pad-item-tools">
          <span class="cloud-status cloud-state-${cloudStatus.state}" title="${escapeHtml(cloudStatus.label)}">${iconSvg("cloud")}</span>
          <button class="pad-icon-button" type="button" data-cloud-action="upload" data-pad-id="${escapeHtml(pad.id)}" aria-label="${escapeHtml(t("padMenu.uploadBackup"))}" title="${escapeHtml(t("padMenu.uploadBackup"))}" ${busy ? "disabled" : ""}>${iconSvg("upload")}</button>
          <button class="pad-icon-button" type="button" data-cloud-action="download" data-pad-id="${escapeHtml(pad.id)}" aria-label="${escapeHtml(t("padMenu.restoreBackup"))}" title="${escapeHtml(t("padMenu.restoreBackup"))}" ${!cloudFile || busy ? "disabled" : ""}>${iconSvg("download")}</button>
          <button class="pad-icon-button danger" type="button" data-cloud-action="delete-cloud" data-pad-id="${escapeHtml(pad.id)}" aria-label="${escapeHtml(t("padMenu.deleteCloudBackup"))}" title="${escapeHtml(t("padMenu.deleteCloudBackup"))}" ${!cloudFile || busy ? "disabled" : ""}>${iconSvg("trash")}</button>
          <button class="pad-icon-button danger" type="button" data-pad-action="delete" data-pad-id="${escapeHtml(pad.id)}" aria-label="${escapeHtml(t("padMenu.deletePad"))}" title="${escapeHtml(t("padMenu.deletePad"))}">${iconSvg("close")}</button>
        </div>
        ${operation ? `
          <div class="pad-sync-progress" aria-label="${escapeHtml(progressText)}">
            <div class="pad-sync-bar" style="width: ${Math.max(0, Math.min(100, Number(operation.progress) || 0))}%"></div>
            <span>${escapeHtml(progressText)}</span>
          </div>
        ` : ""}
        ${hasDeletePanel ? `
          <div class="delete-panel">
            <div class="delete-warning">${escapeHtml(cloudFile ? t("padMenu.deleteWithCloudWarning") : t("padMenu.deleteNoCloudWarning"))}</div>
            <div class="delete-options">
              <button class="menu-button danger" type="button" data-pad-action="delete-local" data-pad-id="${escapeHtml(pad.id)}">${escapeHtml(t("padMenu.deleteLocal"))}</button>
              ${cloudFile ? `<button class="menu-button danger" type="button" data-pad-action="delete-cloud" data-pad-id="${escapeHtml(pad.id)}">${escapeHtml(t("padMenu.deleteCloud"))}</button>` : ""}
              ${cloudFile ? `<button class="menu-button danger strong" type="button" data-pad-action="delete-both" data-pad-id="${escapeHtml(pad.id)}">${escapeHtml(t("padMenu.deleteBoth"))}</button>` : ""}
              <button class="menu-button secondary" type="button" data-pad-action="cancel-delete" data-pad-id="${escapeHtml(pad.id)}">${escapeHtml(t("common.cancel"))}</button>
            </div>
          </div>
        ` : ""}
      `;

      list.appendChild(item);
    }
  }

  dom.themeMenu.appendChild(list);

  const importTitle = document.createElement("div");
  importTitle.className = "pad-menu-title";
  importTitle.textContent = t("import.title");
  dom.themeMenu.appendChild(importTitle);

  const importActions = document.createElement("div");
  importActions.className = "import-actions";
  importActions.innerHTML = `
    <button class="menu-button" id="importZipButton" type="button">${escapeHtml(t("import.zip"))}</button>
    <button class="menu-button" id="importFolderButton" type="button">${escapeHtml(t("import.folder"))}</button>
  `;
  dom.themeMenu.appendChild(importActions);

  const linkImport = document.createElement("div");
  linkImport.className = "link-import";
  linkImport.innerHTML = `
    <input class="link-input" id="importLinkInput" type="url" placeholder="${escapeHtml(t("import.linkPlaceholder"))}" />
    <button class="menu-button" id="importLinkButton" type="button">${escapeHtml(t("import.ok"))}</button>
  `;
  dom.themeMenu.appendChild(linkImport);

  const cloudActions = document.createElement("div");
  cloudActions.className = "cloud-import-actions";
  cloudActions.innerHTML = `
    <button class="menu-button primary" id="importCloudButton" type="button">${escapeHtml(t("import.fromCloud"))}</button>
    <button class="menu-button secondary" id="refreshCloudButton" type="button" aria-label="${escapeHtml(t("cloud.refresh"))}" title="${escapeHtml(t("cloud.refresh"))}">${iconSvg("refresh")}</button>
  `;
  dom.themeMenu.appendChild(cloudActions);

  if (cloudImportOpen) {
    const cloudList = document.createElement("div");
    cloudList.className = "cloud-import-list";

    if (!cloudState.signedIn) {
      cloudList.innerHTML = `<div class="cloud-import-empty">${escapeHtml(t("cloud.signInToList"))}</div>`;
    } else if (!cloudPadMap.size) {
      cloudList.innerHTML = `<div class="cloud-import-empty">${escapeHtml(t("cloud.noBackups"))}</div>`;
    } else {
      for (const file of [...cloudPadMap.values()].sort((a, b) => a.padName.localeCompare(b.padName))) {
        const localExists = pads.some(pad => pad.id === file.padId);
        const operation = cloudOperations.get(file.padId);
        cloudList.insertAdjacentHTML("beforeend", `
          <div class="cloud-import-item${operation ? " syncing" : ""}">
            <div class="cloud-import-copy">
              <span class="pad-name">${escapeHtml(file.padName)}</span>
              <span class="pad-meta">${escapeHtml(metaText([file.version ? `v${file.version}` : "", file.updatedAt, file.size ? formatBytes(file.size) : ""]) || t("cloud.backupMeta"))}</span>
            </div>
            <button class="menu-button ${localExists ? "secondary" : "primary"}" type="button" data-cloud-action="download-file" data-cloud-file-id="${escapeHtml(file.fileId)}">${escapeHtml(localExists ? t("cloud.restore") : t("cloud.download"))}</button>
          </div>
        `);
      }
    }

    dom.themeMenu.appendChild(cloudList);
  }

  const activeActions = document.createElement("div");
  activeActions.className = "pad-actions single";
  activeActions.innerHTML = `
    ${activePad?.manifest.updateUrl ? `<button class="menu-button" id="updatePadButton" type="button">${escapeHtml(t("padMenu.update"))}</button>` : ""}
  `;
  if (activePad?.manifest.updateUrl) dom.themeMenu.appendChild(activeActions);
}
