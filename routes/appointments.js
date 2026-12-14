const express = require("express");
const Appointment = require("../models/Appointment");
const { TIME_SLOTS, ACTIVE_APPOINTMENT_STATUSES } = require("../models/Appointment");
const Service = require("../models/Service");
const User = require("../models/User");
const { authenticate, requireRole } = require("../middleware/auth");
const { asyncHandler, ApiError } = require("../middleware/errors");
const {
  requiredString,
  optionalString,
  oneOf,
  notPastDate,
  escapeRegex,
} = require("../utils/validation");

const router = express.Router();

function serialize(doc) {
  const { _id, __v, ...rest } = doc;
  return { id: String(_id), ...rest };
}

async function decorateAppointments(docs, { includeCustomer = false } = {}) {
  if (docs.length === 0) return [];

  const serviceIds = [...new Set(docs.map((item) => item.serviceId))];
  const customerIds = [...new Set(docs.map((item) => item.customerId))];

  const services = await Service.find({ _id: { $in: serviceIds } }).lean();
  const serviceMap = new Map(services.map((item) => [String(item._id), item]));

  let userMap = new Map();
  if (includeCustomer) {
    const users = await User.find({
      _id: { $in: customerIds.filter((id) => /^[a-f0-9]{24}$/i.test(id)) },
    }).lean();
    userMap = new Map(users.map((user) => [String(user._id), user]));
  }

  return docs.map((doc) => {
    const item = serialize(doc);
    const service = serviceMap.get(item.serviceId);
    if (service) {
      item.service = serialize(service);
    }
    if (includeCustomer) {
      const user = userMap.get(item.customerId);
      if (user) {
        item.customer = {
          id: String(user._id),
          name: user.name,
          email: user.email,
          image: user.image || "",
          phone: user.phone || "",
          isBlocked: Boolean(user.isBlocked),
        };
      }
    }
    return item;
  });
}

function assertActiveSlotAvailable(appointmentDate, timeSlot) {
  return Appointment.findOne({
    appointmentDate,
    timeSlot,
    status: { $in: ACTIVE_APPOINTMENT_STATUSES },
  }).lean();
}

/* --------------------------------- routes --------------------------------- */

router.get(
  "/mine",
  authenticate,
  requireRole("customer"),
  asyncHandler(async (req, res) => {
    const appointments = await Appointment.find({ customerId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();
    res.json({
      success: true,
      count: appointments.length,
      data: serializeMany(appointments),
    });
  }),
);

function serializeMany(docs) {
  return docs.map(serialize);
}

router.get(
  "/slots",
  asyncHandler(async (req, res) => {
    const date = notPastDate(req.query.date, "Date");
    const booked = await Appointment.find({
      appointmentDate: date,
      status: { $in: ACTIVE_APPOINTMENT_STATUSES },
    })
      .select("timeSlot -_id")
      .lean();
    const bookedSlots = booked.map((item) => item.timeSlot);

    res.json({
      success: true,
      data: {
        date,
        slots: TIME_SLOTS.map((slot) => ({
          slot,
          available: !bookedSlots.includes(slot),
        })),
      },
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
      filter.status = oneOf(req.query.status, "Status", [
        "pending",
        "confirmed",
        "cancelled",
      ]);
    }
    if (req.query.paymentStatus && req.query.paymentStatus !== "all") {
      filter.paymentStatus = oneOf(req.query.paymentStatus, "Payment status", [
        "unpaid",
        "paid",
      ]);
    }

    const search = optionalString(req.query.search, "Search", { max: 100 });
    if (search) {
      const pattern = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { customerName: pattern },
        { customerEmail: pattern },
        { serviceName: pattern },
      ];
    }

    const appointments = await Appointment.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      count: appointments.length,
      data: await decorateAppointments(appointments, { includeCustomer: true }),
    });
  }),
);

router.get(
  "/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findById(req.params.id).lean();
    if (!appointment) throw new ApiError(404, "Appointment not found.");

    if (req.user.role !== "admin" && appointment.customerId !== req.user.id) {
      throw new ApiError(403, "You can only view your own appointments.");
    }

    const [data] = await decorateAppointments([appointment], {
      includeCustomer: req.user.role === "admin",
    });
    res.json({ success: true, data });
  }),
);

router.post(
  "/",
  authenticate,
  requireRole("customer"),
  asyncHandler(async (req, res) => {
    const serviceId = requiredString(req.body?.serviceId, "Service", { max: 100 });
    const appointmentDate = notPastDate(
      req.body?.appointmentDate,
      "Appointment date",
    );
    const timeSlot = oneOf(req.body?.timeSlot, "Time slot", TIME_SLOTS);
    const message = optionalString(req.body?.message, "Message", { max: 500 });

    const service = await Service.findById(serviceId).lean();
    if (!service) throw new ApiError(404, "Service not found.");
    if (service.status !== "active") {
      throw new ApiError(400, "This service is not currently available for booking.");
    }

    const duplicate = await Appointment.findOne({
      customerId: req.user.id,
      appointmentDate,
      timeSlot,
      status: { $in: ACTIVE_APPOINTMENT_STATUSES },
    }).lean();
    if (duplicate) {
      throw new ApiError(
        409,
        "You already have an active appointment for this date and time.",
      );
    }

    const taken = await assertActiveSlotAvailable(appointmentDate, timeSlot);
    if (taken) {
      throw new ApiError(
        409,
        "This time slot is already booked. Please choose another slot.",
      );
    }

    const appointment = await Appointment.create({
      serviceId,
      customerId: req.user.id,
      appointmentDate,
      timeSlot,
      message,
      servicePrice: service.price,
      status: "pending",
      paymentStatus: "unpaid",
      serviceName: service.serviceName,
      serviceCategory: service.category,
      serviceImage: service.image,
      customerName: req.user.name,
      customerEmail: req.user.email,
    });

    res.status(201).json({ success: true, data: appointment.toJSON() });
  }),
);

router.patch(
  "/:id/cancel",
  authenticate,
  requireRole("customer"),
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) throw new ApiError(404, "Appointment not found.");

    if (appointment.customerId !== req.user.id) {
      throw new ApiError(403, "You can only cancel your own appointments.");
    }
    if (appointment.status === "cancelled") {
      throw new ApiError(400, "This appointment is already cancelled.");
    }
    if (appointment.status === "confirmed") {
      throw new ApiError(
        400,
        "Confirmed appointments cannot be cancelled online. Please contact the salon.",
      );
    }

    appointment.status = "cancelled";
    await appointment.save();
    res.json({ success: true, data: appointment.toJSON() });
  }),
);

router.patch(
  "/:id/status",
  authenticate,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const status = oneOf(req.body?.status, "Status", ["confirmed", "cancelled"]);
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) throw new ApiError(404, "Appointment not found.");

    if (status === "confirmed" && appointment.status !== "pending") {
      throw new ApiError(400, "Only pending appointments can be confirmed.");
    }
    if (status === "cancelled" && appointment.status === "cancelled") {
      throw new ApiError(400, "This appointment is already cancelled.");
    }

    appointment.status = status;
    await appointment.save();
    res.json({ success: true, data: appointment.toJSON() });
  }),
);

module.exports = router;
