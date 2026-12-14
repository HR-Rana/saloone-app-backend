const mongoose = require("mongoose");

const TIME_SLOTS = [
  "09:00 AM",
  "10:00 AM",
  "11:00 AM",
  "12:00 PM",
  "01:00 PM",
  "02:00 PM",
  "03:00 PM",
  "04:00 PM",
  "05:00 PM",
  "06:00 PM",
  "07:00 PM",
  "08:00 PM",
];

const APPOINTMENT_STATUSES = ["pending", "confirmed", "cancelled"];
const PAYMENT_STATUSES = ["unpaid", "paid"];
const ACTIVE_APPOINTMENT_STATUSES = ["pending", "confirmed"];

const appointmentSchema = new mongoose.Schema(
  {
    serviceId: { type: String, required: true, index: true },
    customerId: { type: String, required: true, index: true },
    appointmentDate: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, "Appointment date must be YYYY-MM-DD"],
      index: true,
    },
    timeSlot: { type: String, required: true, enum: TIME_SLOTS },
    message: { type: String, default: "", trim: true, maxlength: 500 },
    servicePrice: { type: Number, required: true, min: 0 },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "unpaid",
      index: true,
    },
    status: {
      type: String,
      enum: APPOINTMENT_STATUSES,
      default: "pending",
      index: true,
    },
    // Denormalised snapshots so history survives service/user edits.
    serviceName: { type: String, default: "" },
    serviceCategory: { type: String, default: "" },
    serviceImage: { type: String, default: "" },
    customerName: { type: String, default: "" },
    customerEmail: { type: String, default: "" },
  },
  {
    collection: "appointments",
    timestamps: { createdAt: "createdAt", updatedAt: "updatedAt" },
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

appointmentSchema.index({ appointmentDate: 1, timeSlot: 1, status: 1 });
appointmentSchema.index({ customerId: 1, createdAt: -1 });

module.exports =
  mongoose.models.Appointment || mongoose.model("Appointment", appointmentSchema);
module.exports.TIME_SLOTS = TIME_SLOTS;
module.exports.APPOINTMENT_STATUSES = APPOINTMENT_STATUSES;
module.exports.PAYMENT_STATUSES = PAYMENT_STATUSES;
module.exports.ACTIVE_APPOINTMENT_STATUSES = ACTIVE_APPOINTMENT_STATUSES;
