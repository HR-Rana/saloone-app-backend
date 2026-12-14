const mongoose = require("mongoose");

/**
 * Payment records are written exclusively by the verified Stripe webhook
 * handler. There is intentionally no API endpoint that edits this collection.
 */
const transactionSchema = new mongoose.Schema(
  {
    appointmentId: { type: String, required: true, index: true },
    customerId: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, lowercase: true },
    stripeSessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["paid", "failed"],
      required: true,
      index: true,
    },
    customerName: { type: String, default: "" },
    customerEmail: { type: String, default: "" },
    serviceName: { type: String, default: "" },
    serviceId: { type: String, default: "" },
    appointmentDate: { type: String, default: "" },
    timeSlot: { type: String, default: "" },
  },
  {
    collection: "transactions",
    timestamps: { createdAt: "createdAt", updatedAt: false },
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

transactionSchema.index({ createdAt: -1 });

module.exports =
  mongoose.models.Transaction ||
  mongoose.model("Transaction", transactionSchema);
