const express = require("express");
const Service = require("../models/Service");
const { CATEGORIES } = require("../models/Service");
const { authenticate, optionalAuth, requireRole } = require("../middleware/auth");
const { asyncHandler, ApiError } = require("../middleware/errors");
const {
  requiredString,
  optionalString,
  positiveNumber,
  oneOf,
  isHttpUrl,
  escapeRegex,
} = require("../utils/validation");

const router = express.Router();

const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  name_asc: { serviceName: 1 },
};

/** Lean documents keep `_id`; the client expects `id`. */
function serialize(doc) {
  const { _id, __v, ...rest } = doc;
  return { id: String(_id), ...rest };
}

function parseServiceBody(body, { partial = false } = {}) {
  const data = {};

  if (!partial || body.serviceName !== undefined) {
    data.serviceName = requiredString(body.serviceName, "Service name", {
      max: 120,
    });
  }
  if (!partial || body.category !== undefined) {
    data.category = requiredString(body.category, "Category", { max: 80 });
  }
  if (!partial || body.description !== undefined) {
    data.description = requiredString(body.description, "Description", {
      max: 1000,
    });
  }
  if (!partial || body.price !== undefined) {
    data.price = positiveNumber(body.price, "Price");
  }
  if (!partial || body.duration !== undefined) {
    data.duration = positiveNumber(body.duration, "Duration", { integer: true });
  }
  if (!partial || body.image !== undefined) {
    data.image = requiredString(body.image, "Service image", { max: 1000 });
    if (!isHttpUrl(data.image)) {
      throw new ApiError(400, "Service image must be a valid image URL.");
    }
  }
  if (body.status !== undefined) {
    data.status = oneOf(body.status, "Status", ["active", "inactive"]);
  }

  return data;
}

/* --------------------------------- public --------------------------------- */

router.get(
  "/",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const filter = {};
    const wantsAll =
      String(req.query.all || "").toLowerCase() === "true" &&
      req.user?.role === "admin";

    if (!wantsAll) {
      filter.status = "active";
    } else if (req.query.status && ["active", "inactive"].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    if (req.query.category && req.query.category !== "All Categories") {
      filter.category = req.query.category;
    }

    const search = optionalString(req.query.search || req.query.q, "Search", {
      max: 100,
    });
    if (search) {
      const pattern = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ serviceName: pattern }, { category: pattern }];
    }

    const sort = SORTS[req.query.sort] ? req.query.sort : "newest";
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 200);

    const services = await Service.find(filter)
      .sort(SORTS[sort])
      .limit(limit)
      .lean();

    res.json({ success: true, count: services.length, data: services.map(serialize) });
  }),
);

router.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    const counts = await Service.aggregate([
      { $match: { status: "active" } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);

    const data = counts.map((item) => ({
      name: item._id,
      count: item.count,
    }));

    res.json({ success: true, data });
  }),
);

router.get(
  "/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const service = await Service.findById(req.params.id).lean();
    const isAdmin = req.user?.role === "admin";

    if (!service || (!isAdmin && service.status !== "active")) {
      throw new ApiError(404, "Service not found or is no longer available.");
    }

    res.json({ success: true, data: serialize(service) });
  }),
);

/* ---------------------------------- admin --------------------------------- */

router.post(
  "/",
  authenticate,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const data = parseServiceBody(req.body || {});
    const service = await Service.create({
      ...data,
      category:
        data.category || CATEGORIES[0],
      status: data.status || "active",
    });
    res.status(201).json({ success: true, data: service });
  }),
);

router.put(
  "/:id",
  authenticate,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const changes = parseServiceBody(req.body || {}, { partial: true });

    if (Object.keys(changes).length === 0) {
      throw new ApiError(400, "No valid fields were provided.");
    }

    const service = await Service.findByIdAndUpdate(req.params.id, changes, {
      returnDocument: "after",
      runValidators: true,
    });

    if (!service) throw new ApiError(404, "Service not found.");
    res.json({ success: true, data: service });
  }),
);

router.patch(
  "/:id/status",
  authenticate,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const status = oneOf(req.body?.status, "Status", ["active", "inactive"]);
    const service = await Service.findByIdAndUpdate(
      req.params.id,
      { status },
      { returnDocument: "after" },
    );
    if (!service) throw new ApiError(404, "Service not found.");
    res.json({ success: true, data: service });
  }),
);

router.delete(
  "/:id",
  authenticate,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const service = await Service.findByIdAndDelete(req.params.id);
    if (!service) throw new ApiError(404, "Service not found.");
    res.json({ success: true, message: "Service deleted." });
  }),
);

module.exports = router;
