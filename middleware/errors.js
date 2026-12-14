class ApiError extends Error {
  constructor(status, message, details = undefined) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

function notFound(req, res) {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
}

function errorHandler(error, _req, res, _next) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({
      success: false,
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
    });
  }

  if (error.name === "ValidationError") {
    const details = Object.fromEntries(
      Object.entries(error.errors || {}).map(([field, item]) => [
        field,
        item.message,
      ]),
    );
    return res.status(400).json({
      success: false,
      message: "Please check the submitted information.",
      details,
    });
  }

  if (error.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "Invalid identifier supplied.",
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "A record with these details already exists.",
    });
  }

  if (error.name === "MulterError") {
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "The image is too large. Maximum size is 5 MB."
        : "Image upload failed. Please try again.";
    return res.status(400).json({ success: false, message });
  }

  if (error.type === "entity.parse.failed" || error instanceof SyntaxError) {
    return res.status(400).json({
      success: false,
      message: "The request body is not valid JSON.",
    });
  }

  console.error(error);
  return res.status(500).json({
    success: false,
    message: "Something went wrong on the server. Please try again.",
  });
}

module.exports = { ApiError, asyncHandler, notFound, errorHandler };
