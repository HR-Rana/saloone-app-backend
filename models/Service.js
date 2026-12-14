const mongoose = require("mongoose");

const CATEGORIES = [
  "Haircut & Styling",
  "Hair Coloring",
  "Hair Treatment",
  "Facial & Skincare",
  "Makeup",
  "Manicure & Pedicure",
  "Spa & Massage",
];

const serviceSchema = new mongoose.Schema(
  {
    serviceName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    price: {
      type: Number,
      required: true,
      min: [0.01, "Price must be a positive number"],
    },
    // Stored in minutes so sorting/validation stays numeric.
    duration: {
      type: Number,
      required: true,
      min: [1, "Duration must be a positive number of minutes"],
    },
    image: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
      index: true,
    },
  },
  {
    collection: "services",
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

serviceSchema.index({ serviceName: "text", description: "text" });

module.exports = mongoose.models.Service || mongoose.model("Service", serviceSchema);
module.exports.CATEGORIES = CATEGORIES;
