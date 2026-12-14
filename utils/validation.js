const { ApiError } = require("../middleware/errors");

function requiredString(value, field, { max = 500, min = 1 } = {}) {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length < min) {
    throw new ApiError(400, `${field} is required.`);
  }
  if (text.length > max) {
    throw new ApiError(400, `${field} must be ${max} characters or fewer.`);
  }
  return text;
}

function optionalString(value, field, { max = 500 } = {}) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") {
    throw new ApiError(400, `${field} must be text.`);
  }
  const text = value.trim();
  if (text.length > max) {
    throw new ApiError(400, `${field} must be ${max} characters or fewer.`);
  }
  return text;
}

function positiveNumber(value, field, { integer = false } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw new ApiError(400, `${field} must be a positive number.`);
  }
  if (integer && !Number.isInteger(number)) {
    throw new ApiError(400, `${field} must be a whole number.`);
  }
  return number;
}

function oneOf(value, field, allowed) {
  if (!allowed.includes(value)) {
    throw new ApiError(400, `${field} must be one of: ${allowed.join(", ")}.`);
  }
  return value;
}

function isoDate(value, field) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(400, `${field} must be a valid date.`);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, `${field} must be a valid date.`);
  }
  return value;
}

function todayISO() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

function notPastDate(value, field) {
  const date = isoDate(value, field);
  if (date < todayISO()) {
    throw new ApiError(400, `${field} cannot be in the past.`);
  }
  return date;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isHttpUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

module.exports = {
  requiredString,
  optionalString,
  positiveNumber,
  oneOf,
  isoDate,
  todayISO,
  notPastDate,
  escapeRegex,
  isHttpUrl,
};
