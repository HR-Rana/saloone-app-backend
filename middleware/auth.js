const { createRemoteJWKSet, jwtVerify } = require("jose");
const User = require("../models/User");
const { isDBReady } = require("../config/db");

const AUTH_URL = (process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(
  /\/+$/,
  "",
);

let jwks = null;

/**
 * Better Auth's JWT plugin publishes an EdDSA JWKS at /api/auth/jwks.
 * jose caches the keys, so only the first request (or a key rotation)
 * needs a network round-trip.
 */
function getJwks() {
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${AUTH_URL}/api/auth/jwks`));
  }
  return jwks;
}

async function verifyToken(token) {
  const { payload } = await jwtVerify(token, getJwks(), {
    issuer: AUTH_URL,
    audience: AUTH_URL,
  });
  return payload;
}

function bearerToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

/**
 * Resolves the Better Auth user from the JWT subject and re-reads role and
 * block state from the database on every request. A role change or block
 * therefore takes effect immediately, even if an old token is still valid.
 */
async function loadUser(payload) {
  if (!isDBReady()) {
    const error = new Error("Database is unavailable");
    error.status = 503;
    throw error;
  }

  let user = null;

  if (payload.sub) {
    user = await User.findById(payload.sub).lean();
  }
  if (!user && payload.email) {
    user = await User.findOne({ email: String(payload.email).toLowerCase() }).lean();
  }

  return user;
}

async function authenticate(req, res, next) {
  const token = bearerToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please sign in.",
    });
  }

  try {
    const payload = await verifyToken(token);
    const user = await loadUser(payload);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Account no longer exists. Please sign in again.",
      });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: "Your account has been blocked. Contact the salon administrator.",
      });
    }

    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      image: user.image || "",
      role: user.role === "admin" ? "admin" : "customer",
      phone: user.phone || "",
    };
    req.tokenPayload = payload;
    return next();
  } catch (error) {
    if (error.status === 503) return next(error);
    return res.status(401).json({
      success: false,
      message: "Your session has expired. Please sign in again.",
    });
  }
}

/**
 * Same as authenticate, but lets anonymous visitors through. Used on public
 * service endpoints that return extra fields to admins.
 */
async function optionalAuth(req, _res, next) {
  const token = bearerToken(req);
  if (!token) return next();

  try {
    const payload = await verifyToken(token);
    const user = await loadUser(payload);
    if (user && !user.isBlocked) {
      req.user = {
        id: String(user._id),
        name: user.name,
        email: user.email,
        image: user.image || "",
        role: user.role === "admin" ? "admin" : "customer",
        phone: user.phone || "",
      };
    }
  } catch {
    // Ignore invalid optional tokens; the request continues as anonymous.
  }
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res
        .status(401)
        .json({ success: false, message: "Authentication required." });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
    }
    return next();
  };
}

module.exports = { authenticate, optionalAuth, requireRole };
