import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { db } from "./db";
import * as authSchema from "./auth-schema";
import { sendEmail } from "./email";

const isProduction = process.env.NODE_ENV === "production";
const emailConfigured = Boolean(process.env.RESEND_API_KEY);

const envTrustedOrigins = process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL || undefined,
  trustedOrigins: envTrustedOrigins?.length ? envTrustedOrigins : ["*"],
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
