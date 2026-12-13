/**
 * SIAPOS Google Drive Storage Engine
 * Script Properties required:
 * - SIAPOS_STORAGE_SECRET
 * - SIAPOS_ROOT_FOLDER_ID
 */

var CONFIG = {
  maxBytes: 8 * 1024 * 1024,
  publicCategories: ["platform_branding", "school_branding", "avatars", "bank_soal"],
  categories: {
    platform_branding: { scope: "platform", path: ["platform", "branding"], mime: ["image/jpeg", "image/png", "image/webp", "image/x-icon", "image/svg+xml"] },
    database_backups: { scope: "platform", path: ["platform", "database-backups"], mime: ["application/zip", "application/gzip", "application/octet-stream"] },
    school_branding: { scope: "school", path: ["branding"], mime: ["image/jpeg", "image/png", "image/webp", "image/x-icon", "image/svg+xml"] },
    avatars: { scope: "school", path: ["avatars"], mime: ["image/jpeg", "image/png", "image/webp"] },
    bank_soal: { scope: "school", path: ["bank-soal"], mime: ["image/jpeg", "image/png", "image/webp", "image/svg+xml"] },
    materials: { scope: "school", path: ["materials"], mime: ["image/jpeg", "image/png", "image/webp", "application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "text/plain", "application/zip"] },
    assignments: { scope: "school", path: ["assignments"], mime: ["image/jpeg", "image/png", "image/webp", "application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "text/plain", "application/zip"] },
    submissions: { scope: "school", path: ["submissions"], mime: ["image/jpeg", "image/png", "image/webp", "application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "text/plain", "application/zip"] }
  }
};

function doGet() {
  return json_({ status: "ok", service: "SIAPOS Google Drive Storage Engine", version: "1.0.0", timestamp: new Date().toISOString() });
}

function doPost(e) {
  try {
    var input = parseInput_(e);
    authenticate_(input.secret);
    switch (input.action) {
      case "upload": return json_(upload_(input));
      case "delete": return json_(delete_(input));
      case "info": return json_(info_(input));
      default: throw clientError_("ACTION_NOT_ALLOWED", "Action tidak diizinkan.");
    }
  } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    return json_({ status: "error", code: error.code || "INTERNAL_ERROR", message: error.publicMessage || "Permintaan gagal diproses." });
  }
}

function upload_(input) {
  var category = category_(input.category);
  var schoolId = validateScope_(category, input.schoolId);
  var mimeType = String(input.mimeType || "").toLowerCase();
  if (category.mime.indexOf(mimeType) === -1) throw clientError_("INVALID_MIME", "Jenis file tidak diizinkan.");
  var bytes;
  try { bytes = Utilities.base64Decode(String(input.base64 || "")); }
  catch (_) { throw clientError_("INVALID_BASE64", "Isi file tidak valid."); }
  if (!bytes.length || bytes.length > CONFIG.maxBytes) throw clientError_("INVALID_SIZE", "Ukuran file kosong atau melebihi 8 MB.");

  var folder = targetFolder_(category, schoolId);
  var fileName = safeFileName_(input.fileName);
  var file = folder.createFile(Utilities.newBlob(bytes, mimeType, fileName));
  file.setDescription(JSON.stringify({ category: input.category, schoolId: schoolId, ownerId: safeId_(input.ownerId), uploadedAt: new Date().toISOString() }));
  if (CONFIG.publicCategories.indexOf(input.category) !== -1) file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { status: "success", file: fileResponse_(file, input.category, schoolId) };
}

function delete_(input) {
  var category = category_(input.category);
  var schoolId = validateScope_(category, input.schoolId);
  var file = ownedFile_(input.fileId, category, schoolId);
  file.setTrashed(true);
  return { status: "success", deleted: true, fileId: file.getId() };
}

function info_(input) {
  var category = category_(input.category);
  var schoolId = validateScope_(category, input.schoolId);
  return { status: "success", file: fileResponse_(ownedFile_(input.fileId, category, schoolId), input.category, schoolId) };
}

function ownedFile_(fileId, category, schoolId) {
  if (!/^[A-Za-z0-9_-]{10,}$/.test(String(fileId || ""))) throw clientError_("INVALID_FILE_ID", "ID file tidak valid.");
  var file;
  try { file = DriveApp.getFileById(fileId); } catch (_) { throw clientError_("FILE_NOT_FOUND", "File tidak ditemukan."); }
  var targetId = targetFolder_(category, schoolId).getId();
  var parents = file.getParents();
  var owned = false;
  while (parents.hasNext()) if (parents.next().getId() === targetId) owned = true;
  if (!owned) throw clientError_("FILE_SCOPE_MISMATCH", "File tidak berada pada lingkup yang diizinkan.");
  return file;
}

function targetFolder_(category, schoolId) {
  var rootId = PropertiesService.getScriptProperties().getProperty("SIAPOS_ROOT_FOLDER_ID");
  if (!rootId) throw new Error("SIAPOS_ROOT_FOLDER_ID is not configured");
  var folder = DriveApp.getFolderById(rootId);
  if (category.scope === "school") folder = childFolder_(childFolder_(folder, "schools"), schoolId);
  for (var i = 0; i < category.path.length; i++) folder = childFolder_(folder, category.path[i]);
  return folder;
}

function childFolder_(parent, name) {
  var iterator = parent.getFoldersByName(name);
  return iterator.hasNext() ? iterator.next() : parent.createFolder(name);
}

function authenticate_(provided) {
  var expected = PropertiesService.getScriptProperties().getProperty("SIAPOS_STORAGE_SECRET");
  if (!expected || !provided || String(provided) !== String(expected)) throw clientError_("UNAUTHORIZED", "Tidak terautentikasi.");
}

function category_(name) {
  var category = CONFIG.categories[String(name || "")];
  if (!category) throw clientError_("INVALID_CATEGORY", "Kategori storage tidak valid.");
  return category;
}

function validateScope_(category, schoolId) {
  if (category.scope === "platform") return "platform";
  var value = String(schoolId || "");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw clientError_("INVALID_SCHOOL", "Identitas sekolah tidak valid.");
  return value;
}

function safeFileName_(value) {
  var name = String(value || "file").replace(/[^A-Za-z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 180);
  return new Date().getTime() + "_" + Utilities.getUuid() + "_" + (name || "file");
}

function safeId_(value) {
  var id = String(value || "");
  return /^[A-Za-z0-9_-]{0,64}$/.test(id) ? id : "";
}

function fileResponse_(file, category, schoolId) {
  return { fileId: file.getId(), fileName: file.getName(), mimeType: file.getMimeType(), size: file.getSize(),
    fileUrl: file.getUrl(), downloadUrl: "https://drive.google.com/uc?export=download&id=" + encodeURIComponent(file.getId()), category: category, schoolId: schoolId };
}

function parseInput_(e) {
  if (!e || !e.postData || !e.postData.contents) throw clientError_("EMPTY_BODY", "Body wajib diisi.");
  try { return JSON.parse(e.postData.contents); }
  catch (_) { throw clientError_("INVALID_JSON", "Format JSON tidak valid."); }
}

function clientError_(code, message) {
  var error = new Error(code);
  error.code = code;
  error.publicMessage = message;
  return error;
}

function json_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
