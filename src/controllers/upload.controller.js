import { z } from "zod";
import { ApiError } from "../utils/ApiError.js";
import { sendSuccess } from "../utils/response.js";
import { UPLOAD_FOLDERS, uploadImage } from "../services/upload.service.js";

export const uploadQuerySchema = z.object({
  folder: z.enum(UPLOAD_FOLDERS).default("packages"),
});

/** POST /api/uploads/image — multipart form with a single `file` field. */
export async function uploadSingle(req, res) {
  if (!req.file) {
    throw ApiError.badRequest(
      "No image was uploaded. Attach the image as the 'file' field (JPG, PNG or WebP, max 5 MB)."
    );
  }

  const { folder } = req.validated.query;
  const result = await uploadImage({
    buffer: req.file.buffer,
    mimetype: req.file.mimetype,
    folder,
  });

  return sendSuccess(
    res,
    { url: result.url, publicId: result.publicId, provider: result.provider },
    { status: 201 }
  );
}
