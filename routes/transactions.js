const express = require("express");
const Transaction = require("../models/Transaction");
const { authenticate, requireRole } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errors");
const { optionalString, oneOf, escapeRegex } = require("../utils/validation");

const router = express.Router();

router.get(
  "/mine",
  authenticate,
  asyncHandler(async (req, res) => {
    const transactions = await Transaction.find({ customerId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      count: transactions.length,
      data: transactions.map(({ _id, ...rest }) => ({ id: String(_id), ...rest })),
    });
  }),
);

router.get(
  "/",
  authenticate,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const filter = {};

    if (req.query.status && req.query.status !== "all") {
      filter.status = oneOf(req.query.status, "Status", ["paid", "failed"]);
    }

    const search = optionalString(req.query.search, "Search", { max: 100 });
    if (search) {
      const pattern = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { customerName: pattern },
        { customerEmail: pattern },
        { serviceName: pattern },
        { stripeSessionId: pattern },
      ];
    }

    const transactions = await Transaction.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      count: transactions.length,
      data: transactions.map(({ _id, ...rest }) => ({ id: String(_id), ...rest })),
    });
  }),
);

module.exports = router;
