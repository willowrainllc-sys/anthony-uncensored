import { museProposalHandlers } from "@/lib/muse-network-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Muse Network share proposals: pending -> approve/deny, never auto-shared. */
const handlers = museProposalHandlers("share");
export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
