import multer from "multer";
import { ApiError } from "../utils/ApiError.js";
import { ERROR_CODES } from "../utils/codes.js";

/**
 * Image upload middleware (multer, in-memory).
 * - Max 5 MB, single file in the `file` field.
 * - Only JPG, PNG and WebP allowed.
 * The buffer is passed to `services/upload.service.js` which sends it to
 * Cloudinary (or saves locally in development).
 */
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      return cb(
        ApiError.badRequest("Only JPG, PNG or WebP images are allowed.", {
          code: ERROR_CODES.VALIDATION_ERROR,
        })
      );
    }
    cb(null, true);
  },
});

export const uploadSingleImage = upload.single("file");
