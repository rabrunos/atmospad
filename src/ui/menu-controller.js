import { renderThemeMenu as renderThemeMenuUi } from "./render-menus.js";
import { t } from "../i18n/index.js";

export function createMenuController({
  dom,
  state,
  cloudManager,
  getActivePad,
  padLoader,
  setStatus,
  selectPad,
  deleteLocalPad
}) {
  let pendingDeletePadId = null;
  let cloudImportOpen = false;

  function renderThemeMenu() {
    renderThemeMenuUi({
      dom,
      activePad: getActivePad(),
      cloudImportOpen,
      cloudOperations: cloudManager.getOperations(),
      cloudPadMap: cloudManager.getPadMap(),
      cloudState: cloudManager.getState(),
      getPadCloudStatus: pad => cloudManager.getPadCloudStatus(pad),
      pendingDeletePadId,
      pads: state.pads
    });
  }

  function closeMenus() {
    dom.themePicker.classList.remove("open");
    dom.settings.classList.remove("open");
    dom.menuBackdrop.classList.remove("active");
    pendingDeletePadId = null;
  }

  async function handleCloudAction(button) {
    const action = button.dataset.cloudAction;
    const padId = button.dataset.padId;

    if (action === "upload") {
      const pad = state.pads.find(p => p.id === padId);
      await cloudManager.upload(pad);
      return;
    }

    if (action === "download") {
      const file = cloudManager.getPadMap().get(padId);
      if (file) await cloudManager.restore(file);
      return;
    }

    if (action === "download-file") {
      const file = cloudManager.findFileById(button.dataset.cloudFileId);
      if (file) await cloudManager.restore(file);
      return;
    }

    if (action === "delete-cloud") {
      pendingDeletePadId = padId;
      renderThemeMenu();
    }
  }

  async function handlePadAction(button) {
    const action = button.dataset.padAction;
    const padId = button.dataset.padId;

    if (action === "delete") {
      pendingDeletePadId = pendingDeletePadId === padId ? null : padId;
      renderThemeMenu();
      return;
    }

    if (action === "cancel-delete") {
      pendingDeletePadId = null;
      renderThemeMenu();
      return;
    }

    if (action === "delete-local") {
      pendingDeletePadId = null;
      await deleteLocalPad(padId);
      return;
    }

    if (action === "delete-cloud") {
      pendingDeletePadId = null;
      await cloudManager.deleteBackup(padId);
      return;
    }

    if (action === "delete-both") {
      pendingDeletePadId = null;
      const deletedCloud = await cloudManager.deleteBackup(padId);
      if (deletedCloud) await deleteLocalPad(padId);
    }
  }

  async function onThemeMenuClick(event) {
    event.stopPropagation();

    const padSelect = event.target.closest(".pad-select");
    const cloudAction = event.target.closest("[data-cloud-action]");
    const padAction = event.target.closest("[data-pad-action]");
    const importZip = event.target.closest("#importZipButton");
    const importFolder = event.target.closest("#importFolderButton");
    const importLink = event.target.closest("#importLinkButton");
    const importCloud = event.target.closest("#importCloudButton");
    const refreshCloud = event.target.closest("#refreshCloudButton");
    const updatePad = event.target.closest("#updatePadButton");

    if (cloudAction) { await handleCloudAction(cloudAction); return; }
    if (padAction) { await handlePadAction(padAction); return; }

    if (padSelect?.dataset.padId) {
      selectPad(padSelect.dataset.padId);
      return;
    }

    if (importZip) { dom.zipInput.click(); return; }
    if (importFolder) { dom.folderInput.click(); return; }

    if (importLink) {
      const input = dom.themeMenu.querySelector("#importLinkInput");
      try {
        await padLoader.importZipLink(input?.value.trim());
      } catch (error) {
        console.error(error);
        setStatus(t("status.cloudZipCors", { message: error.message }));
      }
      return;
    }

    if (importCloud || refreshCloud) {
      try {
        cloudImportOpen = true;
        await cloudManager.refresh();
        setStatus(t("status.cloudListUpdated"));
      } catch (error) {
        console.error(error);
        setStatus(error.message);
        renderThemeMenu();
      }
      return;
    }

    if (updatePad) {
      const pad = getActivePad();
      if (!pad?.manifest.updateUrl) return;
      try {
        await padLoader.importZipLink(pad.manifest.updateUrl);
      } catch (error) {
        console.error(error);
        setStatus(t("status.padUpdateError", { message: error.message }));
      }
      return;
    }
  }

  function onSettingsClick(event) {
    event.stopPropagation();
    dom.themePicker.classList.remove("open");
    dom.settings.classList.toggle("open");
    dom.menuBackdrop.classList.toggle("active", dom.settings.classList.contains("open"));
  }

  return { renderThemeMenu, closeMenus, onThemeMenuClick, onSettingsClick };
}
