const express = require("express");
const Appointment = require("../models/Appointment");
const Service = require("../models/Service");
const User = require("../models/User");
const Transaction = require("../models/Transaction");
const { authenticate, requireRole } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errors");

const router = express.Router();

router.get(
  "/customer",
  authenticate,
  requireRole("customer"),
  asyncHandler(async (req, res) => {
    const customerId = req.user.id;

    const [statusCounts, paid] = await Promise.all([
      Appointment.aggregate([
        { $match: { customerId } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Transaction.aggregate([
        { $match: { customerId, status: "paid" } },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const byStatus = Object.fromEntries(
      statusCounts.map((item) => [item._id, item.count]),
    );

    res.json({
      success: true,
      data: {
        totalAppointments: statusCounts.reduce((sum, item) => sum + item.count, 0),
        pending: byStatus.pending || 0,
        confirmed: byStatus.confirmed || 0,
        cancelled: byStatus.cancelled || 0,
        paidPayments: paid[0]?.count || 0,
        totalSpent: paid[0]?.total || 0,
        currency: (process.env.STRIPE_CURRENCY || "usd").toLowerCase(),
      },
    });
  }),
);

router.get(
  "/admin",
  authenticate,
  requireRole("admin"),
  asyncHandler(async (_req, res) => {
    const [customers, activeServices, statusCounts, paid] = await Promise.all([
      User.countDocuments({ role: "customer" }),
      Service.countDocuments({ status: "active" }),
      Appointment.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Transaction.aggregate([
        { $match: { status: "paid" } },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const byStatus = Object.fromEntries(
      statusCounts.map((item) => [item._id, item.count]),
    );

    res.json({
      success: true,
      data: {
        totalCustomers: customers,
        activeServices,
        totalAppointments: statusCounts.reduce((sum, item) => sum + item.count, 0),
        pending: byStatus.pending || 0,
        confirmed: byStatus.confirmed || 0,
        cancelled: byStatus.cancelled || 0,
        successfulPayments: paid[0]?.count || 0,
        totalRevenue: paid[0]?.total || 0,
        currency: (process.env.STRIPE_CURRENCY || "usd").toLowerCase(),
      },
    });
  }),
);

module.exports = router;
