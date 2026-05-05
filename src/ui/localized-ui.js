import { getLanguage, LANGUAGE_OPTIONS, t } from "../i18n/index.js";

function setText(element, key) {
  if (element && key) element.textContent = t(key);
}

function setAttribute(element, attribute, key) {
  if (element && key) element.setAttribute(attribute, t(key));
}

export function renderLocalizedUi(dom) {
  document.title = t("app.documentTitle");

  for (const element of dom.localizedElements || []) {
    setText(element, element.dataset.i18n);
    setAttribute(element, "aria-label", element.dataset.i18nAriaLabel);
    setAttribute(element, "placeholder", element.dataset.i18nPlaceholder);
    setAttribute(element, "title", element.dataset.i18nTitle);
  }

  if (dom.languageSelect) {
    dom.languageSelect.replaceChildren(...LANGUAGE_OPTIONS.map(option => {
      const item = document.createElement("option");
      item.value = option.code;
      item.textContent = option.label;
      return item;
    }));
    dom.languageSelect.value = getLanguage();
  }
}
