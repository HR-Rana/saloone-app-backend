const express = require("express");
const Stripe = require("stripe");
const Appointment = require("../models/Appointment");
const Transaction = require("../models/Transaction");
const { authenticate, requireRole } = require("../middleware/auth");
const { asyncHandler, ApiError } = require("../middleware/errors");
const { requiredString } = require("../utils/validation");

const router = express.Router();

const CLIENT_URL = (process.env.CLIENT_URL || "http://localhost:3000").replace(
  /\/+$/,
  "",
);
const CURRENCY = (process.env.STRIPE_CURRENCY || "usd").toLowerCase();

/** Lean documents keep `_id`; the client expects `id`. */
function serializeTransaction(doc) {
  const { _id, __v, ...rest } = doc;
  return { id: String(_id), ...rest };
}

let stripe = null;
function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new ApiError(503, "Stripe is not configured on the server.");
  }
  if (!stripe) {
    stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripe;
}

/* ------------------------------- checkout -------------------------------- */

router.post(
  "/checkout",
  authenticate,
  requireRole("customer"),
  asyncHandler(async (req, res) => {
    const appointmentId = requiredString(req.body?.appointmentId, "Appointment", {
      max: 100,
    });

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) throw new ApiError(404, "Appointment not found.");
    if (appointment.customerId !== req.user.id) {
      throw new ApiError(403, "You can only pay for your own appointments.");
    }
    if (appointment.status !== "confirmed") {
      throw new ApiError(400, "Only confirmed appointments can be paid for.");
    }
    if (appointment.paymentStatus === "paid") {
      throw new ApiError(400, "This appointment has already been paid.");
    }

    const client = getStripe();

    let session;
    try {
      session = await client.checkout.sessions.create({
        mode: "payment",
        customer_email: req.user.email,
        client_reference_id: String(appointment._id),
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: CURRENCY,
              unit_amount: Math.max(1, Math.round(appointment.servicePrice * 100)),
              product_data: {
                name: appointment.serviceName || "Salon appointment",
                description: `${appointment.appointmentDate} at ${appointment.timeSlot}`,
              },
            },
          },
        ],
        metadata: {
          appointmentId: String(appointment._id),
          customerId: appointment.customerId,
          serviceName: appointment.serviceName || "",
          appointmentDate: appointment.appointmentDate,
          timeSlot: appointment.timeSlot,
        },
        success_url: `${CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${CLIENT_URL}/payment/cancel?appointment_id=${appointment._id}`,
      });
    } catch (error) {
      console.error("Stripe checkout failed:", error.message);
      throw new ApiError(
        503,
        "Online payments are not available right now. Please try again later.",
      );
    }

    res.json({
      success: true,
      data: { url: session.url, sessionId: session.id },
    });
  }),
);

/* -------------------------------- webhook -------------------------------- */

async function upsertTransaction(session, status) {
  const appointment = session.metadata?.appointmentId
    ? await Appointment.findById(session.metadata.appointmentId).lean()
    : null;

  const amount =
    typeof session.amount_total === "number"
      ? session.amount_total / 100
      : appointment?.servicePrice || 0;

  await Transaction.findOneAndUpdate(
    { stripeSessionId: session.id },
    {
      $set: {
        appointmentId: session.metadata?.appointmentId || "",
        customerId: session.metadata?.customerId || appointment?.customerId || "",
        amount,
        currency: (session.currency || CURRENCY).toLowerCase(),
        status,
        customerName: appointment?.customerName || "",
        customerEmail: appointment?.customerEmail || session.customer_details?.email || "",
        serviceName: appointment?.serviceName || session.metadata?.serviceName || "",
        serviceId: appointment?.serviceId || "",
        appointmentDate: appointment?.appointmentDate || "",
        timeSlot: appointment?.timeSlot || "",
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );

  return appointment;
}

async function handlePaidSession(session) {
  if (session.payment_status !== "paid") return;

  const appointment = await upsertTransaction(session, "paid");
  if (!appointment) return;

  // Payment status changes here only - never from a client request.
  await Appointment.updateOne(
    { _id: appointment._id, paymentStatus: "unpaid" },
    { $set: { paymentStatus: "paid" } },
  );
}

async function handleWebhook(req, res) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).json({
      success: false,
      message: "Stripe webhook secret is not configured.",
    });
  }
  if (!process.env.STRIPE_SECRET_KEY) {
    return res.status(503).json({
      success: false,
      message: "Stripe secret key is not configured.",
    });
  }

  const signature = req.headers["stripe-signature"];
  let event;

  try {
    event = getStripe().webhooks.constructEvent(
      req.body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch (error) {
    console.error(`Stripe webhook signature failed: ${error.message}`);
    return res.status(400).json({
      success: false,
      message: "Invalid Stripe webhook signature.",
    });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await handlePaidSession(event.data.object);
        break;

      case "checkout.session.async_payment_failed":
      case "checkout.session.expired":
        await upsertTransaction(event.data.object, "failed");
        break;

      default:
        break;
    }
  } catch (error) {
    console.error(`Stripe webhook handling failed: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Webhook could not be processed.",
    });
  }

  return res.json({ received: true });
}

/* ---------------------------- payment status ----------------------------- */

router.get(
  "/status/:sessionId",
  authenticate,
  asyncHandler(async (req, res) => {
    const transaction = await Transaction.findOne({
      stripeSessionId: req.params.sessionId,
    }).lean();

    if (!transaction) {
      return res.json({
        success: true,
        data: { paid: false, pending: true, transaction: null },
      });
    }

    if (
      req.user.role !== "admin" &&
      transaction.customerId !== req.user.id
    ) {
      throw new ApiError(403, "You can only view your own payments.");
    }

    res.json({
      success: true,
      data: {
        paid: transaction.status === "paid",
        pending: false,
        transaction: serializeTransaction(transaction),
      },
    });
  }),
);

module.exports = router;
module.exports.handleWebhook = handleWebhook;
