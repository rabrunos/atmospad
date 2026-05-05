import { APP_INFO_URL } from "../config/constants.js";
import { DEFAULT_APP_INFO } from "../config/defaults.js";
import { t } from "../i18n/index.js";

function createExternalLink(text, url) {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = text;
  return link;
}

function setTextOrLink(container, text, url) {
  container.replaceChildren(url ? createExternalLink(text, url) : document.createTextNode(text));
}

export async function loadAppInfo() {
  try {
    const response = await fetch(APP_INFO_URL, { cache: "no-cache" });
    if (!response.ok) throw new Error(t("errors.appInfoUnavailable"));
    const info = await response.json();
    return { ...DEFAULT_APP_INFO, ...info };
  } catch (error) {
    console.warn(error);
    return { ...DEFAULT_APP_INFO };
  }
}

export function renderAppInfo(dom, info = DEFAULT_APP_INFO) {
  const creator = info.creator || DEFAULT_APP_INFO.creator;
  const version = info.version || DEFAULT_APP_INFO.version;
  const updatedAt = info.updatedAt || DEFAULT_APP_INFO.updatedAt;
  const githubUrl = info.githubUrl || "";

  setTextOrLink(dom.appCreator, creator, info.creatorUrl || "");
  dom.appVersion.textContent = version;
  dom.appUpdatedAt.textContent = updatedAt;
  dom.appGithubRow.classList.toggle("hidden", !githubUrl);
  setTextOrLink(dom.appGithub, "AtmosPad", githubUrl);
}
