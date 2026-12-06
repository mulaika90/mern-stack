
import { randomBytes, timingSafeEqual } from "node:crypto";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import userModel from "../models/users.model.js";

const stateCookieName = "google_oauth_state";

const callbackURL =
  process.env.GOOGLE_CALLBACK_URL ||
  "http://localhost:3000/api/auth/google/callback";

export const googleOAuthConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID &&
  process.env.GOOGLE_CLIENT_SECRET
);

function stateCookieOptions(includeMaxAge = true) {
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/google"
  };

  if (includeMaxAge) {
    options.maxAge = 5 * 60 * 1000;
  }

  return options;
}

function valuesMatch(left, right) {
  const a = Buffer.from(left || "");
  const b = Buffer.from(right || "");

  return (
    a.length === b.length &&
    timingSafeEqual(a, b)
  );
}

// Secure cookie-based OAuth state and PKCE storage
const googleStateStore = {
  store(req, verifier, state, meta, callback) {
    const handle = randomBytes(32).toString("hex");

    const cookieValue = Buffer.from(
      JSON.stringify({
        handle,
        verifier,
        state
      })
    ).toString("base64url");

    req.res.cookie(
      stateCookieName,
      cookieValue,
      stateCookieOptions()
    );

    callback(null, handle);
  },

  verify(req, providedHandle, meta, callback) {
    const cookieValue = req.cookies?.[stateCookieName];

    req.res.clearCookie(
      stateCookieName,
      stateCookieOptions(false)
    );

    if (typeof cookieValue !== "string") {
      return callback(null, false);
    }

    let storedState;

    try {
      storedState = JSON.parse(
        Buffer.from(cookieValue, "base64url").toString("utf8")
      );
    } catch {
      return callback(null, false);
    }

    if (
      typeof storedState.handle !== "string" ||
      typeof storedState.verifier !== "string" ||
      !valuesMatch(storedState.handle, providedHandle)
    ) {
      return callback(null, false);
    }

    callback(null, storedState.verifier, storedState.state);
  }
};

async function findOrCreateGoogleUser(profile) {
  const email = profile.emails?.[0]?.value
    ?.trim()
    .toLowerCase();

  if (!email || profile._json?.email_verified !== true) {
    throw new Error("Google did not provide a verified email.");
  }

  const existingGoogleUser = await userModel.findOne({
    googleId: profile.id
  });

  if (existingGoogleUser) {
    return existingGoogleUser;
  }

  const existingEmailUser = await userModel.findOne({ email });

  if (existingEmailUser) {
    if (
      existingEmailUser.googleId &&
      existingEmailUser.googleId !== profile.id
    ) {
      throw new Error(
        "This email is linked to another Google account."
      );
    }

    existingEmailUser.googleId = profile.id;
    await existingEmailUser.save();

    return existingEmailUser;
  }

  const usernameBase =
    email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "") ||
    "google-user";

  let username = usernameBase;
  let suffix = 1;

  while (await userModel.exists({ username })) {
    username = `${usernameBase}-${suffix}`;
    suffix++;
  }

  try {
    return await userModel.create({
      username,
      email,
      googleId: profile.id,
      password: null
    });
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }

    const racedUser = await userModel.findOne({
      $or: [
        { googleId: profile.id },
        { email }
      ]
    });

    if (!racedUser) {
      throw error;
    }

    if (
      racedUser.googleId &&
      racedUser.googleId !== profile.id
    ) {
      throw new Error(
        "This email is linked to another Google account."
      );
    }

    racedUser.googleId = profile.id;
    await racedUser.save();

    return racedUser;
  }
}

if (googleOAuthConfigured) {
  passport.use(
    "google",
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL,
        scope: ["profile", "email"],
        pkce: "S256",
        store: googleStateStore
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const user = await findOrCreateGoogleUser(profile);
          return done(null, user);
        } catch (error) {
          return done(error);
        }
      }
    )
  );
}

export default passport;
