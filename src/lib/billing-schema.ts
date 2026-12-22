import {
  bigint,
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * `user_id` is a namespaced key (`better-auth:<id>` or `supabase:<id>`) rather
 * than a foreign key: the app has two identity systems and only one of them
 * lives in the `user` table, so a foreign key would reject Supabase buyers.
 */
export const purchases = pgTable(
  "purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id"),
    type: text("type").notNull(),
    productId: text("product_id").notNull(),
    productName: text("product_name").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    status: text("status").notNull(),
    provider: text("provider").notNull(),
    providerRef: text("provider_ref").notNull().unique(),
    providerPaymentId: text("provider_payment_id"),
    method: text("method"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    currentEnd: timestamp("current_end", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false),
    customerId: text("customer_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("purchases_user_id_idx").on(table.userId),
    index("purchases_provider_ref_idx").on(table.providerRef),
  ],
);

export type Purchase = typeof purchases.$inferSelect;
