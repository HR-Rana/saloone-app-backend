const express = require("express");
const User = require("../models/User");
const Appointment = require("../models/Appointment");
const Transaction = require("../models/Transaction");
const { authenticate, requireRole } = require("../middleware/auth");
const { asyncHandler, ApiError } = require("../middleware/errors");
const {
  optionalString,
  requiredString,
  escapeRegex,
  isHttpUrl,
} = require("../utils/validation");

const router = express.Router();

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    image: user.image || "",
    phone: user.phone || "",
    role: user.role === "admin" ? "admin" : "customer",
    isBlocked: Boolean(user.isBlocked),
    createdAt: user.createdAt,
  };
}

/* --------------------------------- profile -------------------------------- */

router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).lean();
    if (!user) throw new ApiError(404, "Account not found.");
    res.json({ success: true, data: publicUser(user) });
  }),
);

router.patch(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const changes = {};

    // Whitelist only. role, isBlocked and email are deliberately not writable.
    if (req.body?.name !== undefined) {
      changes.name = requiredString(req.body.name, "Name", { max: 120 });
    }
    if (req.body?.phone !== undefined) {
      const phone = optionalString(req.body.phone, "Phone", { max: 30 });
      if (phone && !/^[+0-9()\-\s]{6,30}$/.test(phone)) {
        throw new ApiError(400, "Please enter a valid phone number.");
      }
      changes.phone = phone;
    }
    if (req.body?.image !== undefined) {
      const image = optionalString(req.body.image, "Profile image", { max: 1000 });
      if (image && !isHttpUrl(image)) {
        throw new ApiError(400, "Profile image must be a valid image URL.");
      }
      changes.image = image;
    }

    if (Object.keys(changes).length === 0) {
      throw new ApiError(400, "No editable profile fields were provided.");
    }

    const user = await User.findByIdAndUpdate(req.user.id, changes, {
      returnDocument: "after",
    });
    if (!user) throw new ApiError(404, "Account not found.");

    res.json({ success: true, data: publicUser(user) });
  }),
);

/* ------------------------------- admin users ------------------------------ */

router.get(
  "/",
  authenticate,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const filter = { role: "customer" };
    const search = optionalString(req.query.search, "Search", { max: 100 });
    if (search) {
      const pattern = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: pattern }, { email: pattern }];
    }
    if (req.query.blocked === "true") filter.isBlocked = true;

    const users = await User.find(filter).sort({ createdAt: -1 }).lean();
    const ids = users.map((user) => String(user._id));

    const [bookingCounts, spend] = await Promise.all([
      Appointment.aggregate([
        { $match: { customerId: { $in: ids } } },
        { $group: { _id: "$customerId", count: { $sum: 1 } } },
      ]),
      Transaction.aggregate([
        { $match: { customerId: { $in: ids }, status: "paid" } },
        { $group: { _id: "$customerId", total: { $sum: "$amount" } } },
      ]),
    ]);

    const bookingMap = new Map(bookingCounts.map((item) => [item._id, item.count]));
    const spendMap = new Map(spend.map((item) => [item._id, item.total]));

    res.json({
      success: true,
      count: users.length,
      data: users.map((user) => ({
        ...publicUser(user),
        appointmentCount: bookingMap.get(String(user._id)) || 0,
        totalSpent: spendMap.get(String(user._id)) || 0,
      })),
    });
  }),
);

router.get(
  "/:id",
  authenticate,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id).lean();
    if (!user) throw new ApiError(404, "User not found.");

    const [appointmentCount, paidTotal] = await Promise.all([
      Appointment.countDocuments({ customerId: String(user._id) }),
      Transaction.aggregate([
        { $match: { customerId: String(user._id), status: "paid" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
    ]);

    res.json({
      success: true,
      data: {
        ...publicUser(user),
        appointmentCount,
        totalSpent: paidTotal[0]?.total || 0,
      },
    });
  }),
);

router.patch(
  "/:id/block",
  authenticate,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    if (typeof req.body?.isBlocked !== "boolean") {
      throw new ApiError(400, "isBlocked must be true or false.");
    }

    const user = await User.findById(req.params.id);
    if (!user) throw new ApiError(404, "User not found.");
    if (user.role === "admin") {
      throw new ApiError(400, "Administrator accounts cannot be blocked.");
    }
    if (String(user._id) === req.user.id) {
      throw new ApiError(400, "You cannot block your own account.");
    }

    user.isBlocked = req.body.isBlocked;
    await user.save();

    res.json({
      success: true,
      message: user.isBlocked
        ? "Customer has been blocked."
        : "Customer has been unblocked.",
      data: publicUser(user.toObject()),
    });
  }),
);

module.exports = router;
