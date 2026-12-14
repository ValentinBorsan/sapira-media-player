const types = {
  docx: { description: "Word (.docx)", accept: { "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"] } },
  odt: { description: "OpenDocument (.odt)", accept: { "application/vnd.oasis.opendocument.text": [".odt"] } },
};

export function fileFormat(file) {
  return file.name.split(".").pop().toLowerCase();
}

export function sourceIdentity(file) {
  return JSON.stringify([file.name, file.size, file.lastModified]);
}

export async function fileFingerprint(file) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function pickDocument() {
  const [handle] = await window.showOpenFilePicker({
    types: [...Object.values(types), { description: "PDF (.pdf)", accept: { "application/pdf": [".pdf"] } }],
    excludeAcceptAllOption: true,
  });
  return { file: await handle.getFile(), handle };
}

export async function pickDocumentDestination(format, name) {
  const handle = await window.showSaveFilePicker({
    suggestedName: name,
    types: [types[format]],
    excludeAcceptAllOption: true,
  });
  if (fileFormat(handle) !== format) throw Error("fileType");
  return handle;
}

async function checkFingerprint(handle, expected) {
  if (await fileFingerprint(await handle.getFile()) !== expected) throw Error("fileChanged");
}

export async function writeDocumentFile(handle, blob, expected) {
  if (expected) await checkFingerprint(handle, expected);
  const writable = await handle.createWritable({ mode: "exclusive" });
  try {
    await writable.write(blob);
    if (expected) await checkFingerprint(handle, expected);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => {});
    throw error;
  }
}
