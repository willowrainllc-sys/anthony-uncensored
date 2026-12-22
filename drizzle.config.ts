import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  out: "./drizzle",
  schema: [
    "./src/lib/auth-schema.ts",
    "./src/lib/chat-schema.ts",
    "./src/lib/billing-schema.ts",
  ],
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
