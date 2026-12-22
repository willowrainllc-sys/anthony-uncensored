import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { db } from "./db";
import * as authSchema from "./auth-schema";
import { sendEmail, sendWelcomeEmail } from "./email";
import { getSiteUrl, getTrustedOrigins } from "./site";
import { getSystemConfig } from "./system";

const isProduction = process.env.NODE_ENV === "production";
const emailConfigured = Boolean(process.env.RESEND_API_KEY);

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

export const googleEnabled = Boolean(googleClientId && googleClientSecret);

export const auth = betterAuth({
  baseURL: getSiteUrl(),
  trustedOrigins: getTrustedOrigins(),
  ...(googleEnabled
    ? {
        socialProviders: {
          google: {
            clientId: googleClientId!,
            clientSecret: googleClientSecret!,
          },
        },
      }
    : {}),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: authSchema,
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: emailConfigured,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Reset your password",
        heading: "Reset your password",
        body: "Click the button below to choose a new password. If you didn't ask for this, you can ignore this email.",
        url,
        action: "Reset password",
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Verify your email",
        heading: "Confirm your email",
        body: "Click the button below to verify your email address and finish creating your account.",
        url,
        action: "Verify email",
      });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 90,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          if (!user.email) return;
          await sendWelcomeEmail({
            to: user.email,
            name: user.name,
            appName: getSystemConfig().name,
            appUrl: getSiteUrl(),
          });
        },
      },
    },
  },
  plugins: [twoFactor()],
  advanced: {
    trustedProxyHeaders: true,
    ...(isProduction
      ? {}
      : {
          defaultCookieAttributes: {
            sameSite: "none" as const,
            secure: true,
          },
        }),
  },
});
