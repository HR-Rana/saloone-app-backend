const express = require("express");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const { authenticate } = require("../middleware/auth");
const { asyncHandler, ApiError } = require("../middleware/errors");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_req, file, callback) {
    if (!file.mimetype || !file.mimetype.startsWith("image/")) {
      return callback(new ApiError(400, "Only image files can be uploaded."));
    }
    return callback(null, true);
  },
});

const configured = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET,
);

if (configured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

function uploadBuffer(buffer, folder) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `salonbook/${folder}`,
        resource_type: "image",
        transformation: [{ width: 1400, height: 1400, crop: "limit" }],
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve(result);
      },
    );
    stream.end(buffer);
  });
}

router.post(
  "/",
  authenticate,
  upload.single("image"),
  asyncHandler(async (req, res) => {
    if (!configured) {
      throw new ApiError(
        503,
        "Image uploads are not configured. Add Cloudinary credentials to the server environment.",
      );
    }
    if (!req.file) {
      throw new ApiError(400, "Please choose an image to upload.");
    }

    const folder =
      req.body?.folder === "services" && req.user.role === "admin"
        ? "services"
        : "profiles";

    const result = await uploadBuffer(req.file.buffer, folder);

    res.status(201).json({
      success: true,
      data: {
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width,
        height: result.height,
      },
    });
  }),
);

module.exports = router;
