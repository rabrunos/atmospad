export function slugify(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "pad";
}

export function normalizeFileToken(value) {
  return value
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/[\u266f\uff03]/g, "#")
    .replace(/[\u266d]/g, "b")
    .replace(/\s+/g, "");
}

export function getExtension(path) {
  return path.split(".").pop().toLowerCase();
}
