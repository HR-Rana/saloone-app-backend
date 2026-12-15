const mongoose = require("mongoose");

/**
 * Read/limited-write view of the `users` collection managed by Better Auth.
 * Better Auth owns password hashes (in `accounts`), sessions and verification
 * tokens; this API only reads identity fields and updates safe fields such as
 * `role`, `isBlocked`, `name`, `image` and `phone`.
 */
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    // Index already exists on the Better Auth-managed collection, so this
    // schema intentionally does not declare one to avoid an options conflict.
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    emailVerified: { type: Boolean, default: false },
    image: { type: String, default: "" },
    role: {
      type: String,
      enum: ["customer", "admin"],
      default: "customer",
      index: true,
    },
    isBlocked: { type: Boolean, default: false },
    phone: { type: String, default: "" },
    createdAt: { type: Date },
    updatedAt: { type: Date },
  },
  {
    collection: "users",
    versionKey: false,
    timestamps: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        return ret;
      },
    },
  },
);

module.exports = mongoose.models.User || mongoose.model("User", userSchema);
