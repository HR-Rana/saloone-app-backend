try {
  process.loadEnvFile();
} catch {
  // .env is optional; real deployments inject environment variables.
}

const express = require("express");
const cors = require("cors");
const { connectDB, closeDB, isDBReady } = require("./config/db");
const Service = require("./models/Service");
const Appointment = require("./models/Appointment");
const Transaction = require("./models/Transaction");
const servicesRouter = require("./routes/services");
const appointmentsRouter = require("./routes/appointments");
const usersRouter = require("./routes/users");
const transactionsRouter = require("./routes/transactions");
const paymentsRouter = require("./routes/payments");
const statsRouter = require("./routes/stats");
const uploadsRouter = require("./routes/uploads");
const { notFound, errorHandler } = require("./middleware/errors");

const app = express();
const PORT = process.env.PORT || 5000;

const fallbackOrigins = [
  "http://localhost:3000",
  "https://saloone-app-frontend.vercel.app",
];

const allowedOrigins = (process.env.CLIENT_URL || fallbackOrigins.join(","))
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.set("trust proxy", 1);

app.use(
  cors({
    origin(origin, callback) {
      // Server-to-server calls and curl have no Origin header.
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, "");
      if (allowedOrigins.includes(normalized)) return callback(null, true);
      // Respond without CORS headers instead of throwing a 500.
      console.warn(`Blocked CORS origin: ${origin}`);
      return callback(null, false);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 86400,
  }),
);

/* Stripe needs the raw request body to verify the webhook signature. */
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  paymentsRouter.handleWebhook,
);

app.use(express.json({ limit: "1mb" }));

app.use((req, _res, next) => {
  if (req.path !== "/api/health") {
    console.log(`${req.method} ${req.originalUrl}`);
  }
  next();
});

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "SalonBook API is running",
    endpoints: [
      "/api/health",
      "/api/services",
      "/api/appointments",
      "/api/users",
      "/api/transactions",
      "/api/stats/customer",
      "/api/stats/admin",
      "/api/payments/checkout",
    ],
  });
});

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    status: "ok",
    database: isDBReady() ? "connected" : "unavailable",
    uptime: process.uptime(),
  });
});

app.use("/api", async (req, res, next) => {
  // Serverless hosts (Vercel) do not run start(), so connect on demand.
  if (!isDBReady()) await connectDB();
  if (req.path === "/health") return next();
  if (!isDBReady()) {
    return res.status(503).json({
      success: false,
      message:
        "The database is unavailable right now. Please try again in a moment.",
    });
  }
  return next();
});

app.use("/api/services", servicesRouter);
app.use("/api/appointments", appointmentsRouter);
app.use("/api/users", usersRouter);
app.use("/api/transactions", transactionsRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/stats", statsRouter);
app.use("/api/uploads", uploadsRouter);

app.use(notFound);
app.use(errorHandler);

async function start() {
  await connectDB();

  if (isDBReady()) {
    try {
      await Promise.all([
        Service.init(),
        Appointment.init(),
        Transaction.init(),
      ]);
    } catch (error) {
      console.warn(`Index setup skipped: ${error.message}`);
    }
  }

  const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(
      `Data source: ${isDBReady() ? `MongoDB (${process.env.DB_NAME || "saloone"})` : "unavailable"}`,
    );
    console.log(
      `CORS allowed origins: ${allowedOrigins.length ? allowedOrigins.join(", ") : "none"}`,
    );
  });

  const shutdown = async () => {
    server.close();
    await closeDB();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

// Only listen when run directly (`npm run dev` / `npm start`). On Vercel the
// app is imported as a single serverless function and start() must not run.
if (require.main === module) {
  start();
} else if (process.env.VERCEL) {
  // Warm the database connection during a serverless cold start.
  connectDB();
}

module.exports = app;
