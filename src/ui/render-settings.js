export function updateSwitch(button, enabled) {
  button.classList.toggle("active", enabled);
}

export function updateAnimateActivePad(dom, state) {
  dom.body.classList.toggle("animate-active-pad", state.animateActivePad);
}

export function updateWakeButton(dom, state) {
  dom.wakeButton.classList.toggle("active", state.keepScreenAwake);
  dom.wakeButton.setAttribute("aria-label", state.keepScreenAwake ? "Desativar manter tela acesa" : "Ativar manter tela acesa");
}

export function updateVolumeUi(dom, state) {
  const value = Math.round(state.volume * 100);
  dom.volumeSlider.value = String(value);
  dom.volumeStrip.style.setProperty("--volume-percent", `${value}%`);
  dom.volumeStrip.classList.toggle("muted", value === 0);
  dom.volumeStrip.classList.toggle("hidden", !state.showVolumeControl);
}

export function renderGlobalSettingsUi(dom, state) {
  dom.sharpOption.classList.toggle("active", state.notation === "sharp");
  dom.flatOption.classList.toggle("active", state.notation === "flat");
  updateSwitch(dom.showVolumeControl, state.showVolumeControl);
  updateSwitch(dom.showProgressControl, state.showProgressControl);
  updateSwitch(dom.keepScreenAwake, state.keepScreenAwake);
  updateSwitch(dom.animateActivePad, state.animateActivePad);
  updateSwitch(dom.swipeVariation, state.swipeVariation);
  updateVolumeUi(dom, state);
  updateAnimateActivePad(dom, state);
  updateWakeButton(dom, state);
}

export function renderPadSettingsUi(dom, state) {
  updateSwitch(dom.stopOnThemeChange, state.stopOnThemeChange);
  updateSwitch(dom.resetVariationOnLeave, state.resetVariationOnLeave);
  dom.loopFadeSeconds.value = String(state.loopFadeSeconds);
  dom.loopFadeValue.textContent = `${state.loopFadeSeconds.toFixed(state.loopFadeSeconds % 1 ? 1 : 0)}s`;
  dom.noteSwitchFadeSeconds.value = String(state.noteSwitchFadeSeconds);
  dom.noteSwitchFadeValue.textContent = `${state.noteSwitchFadeSeconds.toFixed(state.noteSwitchFadeSeconds % 1 ? 1 : 0)}s`;
}

export function renderCloudProfile(dom, cloudState) {
  const profile = cloudState.profile;
  const configured = cloudState.configured;
  const signedIn = cloudState.signedIn;

  dom.googleSignInButton.disabled = !configured;
  dom.googleSignInButton.classList.toggle("hidden", signedIn);
  dom.googleSignOutButton.classList.toggle("hidden", !signedIn);

  dom.cloudAvatar.replaceChildren();
  dom.cloudAvatar.classList.toggle("has-image", Boolean(profile?.picture));

  if (profile?.picture) {
    const image = document.createElement("img");
    image.src = profile.picture;
    image.alt = "";
    dom.cloudAvatar.appendChild(image);
  } else {
    dom.cloudAvatar.textContent = "G";
  }

  if (!configured) {
    dom.cloudAccountName.textContent = "Google Drive nao configurado";
    dom.cloudAccountStatus.textContent = "Informe o OAuth Client ID em assets/data/cloud-config.json.";
    dom.cloudStatusLine.textContent = "A nuvem fica desativada ate configurar o Client ID.";
    return;
  }

  if (signedIn) {
    dom.cloudAccountName.textContent = profile?.name || "Google conectado";
    dom.cloudAccountStatus.textContent = "Pasta privada do app no Drive.";
    dom.cloudStatusLine.textContent = "Backups manuais por pad. Mantenha o app aberto durante upload/download.";
    return;
  }

  dom.cloudAccountName.textContent = "Google Drive opcional";
  dom.cloudAccountStatus.textContent = "Funciona sem login.";
  dom.cloudStatusLine.textContent = "Use para salvar/restaurar pads na pasta privada do app.";
}
