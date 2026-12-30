import cloudinary from "./cloudinary.js";
import common from "./common.js";

// Files the browser uploads straight to Cloudinary: verification documents, card files (profile) and chat files.
// Vercel refuses a request over 4.5 MB before it reaches the backend, so files never pass through our servers:
//   1. POST .../upload-signature { file_type } → signature(folder, type): where and under which name to upload
//   2. the browser uploads the file to Cloudinary (photos over 2 MB are made smaller first)
//   3. the save API gets { public_id, version, signature, file_name } (uploadRef in commonValidation.js) and checks
//      it with read(): really Cloudinary's answer, in the folder it was signed for, its real type and its size
// Files stay private (authenticated) and as they were uploaded (not encrypted)

// Step 1. direct false = Cloudinary isn't set up here: the app sends the file to the old form-data API instead
const signature = (folder, fileType, maxMB) => {
    if (!cloudinary.isReady()) {
        return { direct: false };
    }
    return { direct: true, ...cloudinary.signedUpload(folder, fileType), max_mb: maxMB };
};

// Step 3, for one file. ref = { public_id, version, signature, file_name }; types = the allowed types.
// Answers { file: { publicId, name, file_type, buffer, size } } or { errorKey, data, keep }.
// keep = the file isn't this user's upload (or not Cloudinary's answer): it must not be removed
const read = async ({ folder, ref, types, maxMB }) => {
    const publicId = ref.public_id;
    if (!cloudinary.isInFolder(folder, publicId) || !cloudinary.isGenuineUpload(publicId, ref.version, ref.signature)) {
        return { errorKey: "rest_resume_upload_invalid", keep: true };
    }
    const buffer = await cloudinary.readFile(publicId);
    const name = common.cleanFileName(ref.file_name || publicId.split("/").pop());
    // The real type from the first bytes: the public_id ends with the type declared in step 1
    const file_type = common.fileTypeOf({ originalname: publicId, buffer });
    if (!file_type || !types.includes(file_type)) {
        return { errorKey: "rest_file_type_not_allowed", data: { file: name, allowed_types: types } };
    }
    if (buffer.length > maxMB * 1024 * 1024) {
        return { errorKey: "rest_file_too_large", data: { file: name } };
    }
    return { file: { publicId, name, file_type, buffer, size: buffer.length } };
};

// Removes uploads that were refused (never the ones read() said to keep)
const removeAll = async (publicIds) => {
    for (const publicId of publicIds) {
        await cloudinary.removeFile(publicId); // logs its own errors
    }
};

export default { signature, read, removeAll };
