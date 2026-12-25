import { museProposalHandlers } from "@/lib/muse-network-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Muse Network task proposals: pending -> approve/deny, never auto-run. */
const handlers = museProposalHandlers("task");
export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
