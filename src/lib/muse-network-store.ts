import { randomUUID } from "node:crypto";
import {
  museAppLabelForHost,
  type MuseProposal,
  type MuseProposalInput,
  type MuseProposalKind,
} from "./muse-network-protocol";

/**
 * MUSE-NETWORK-1 pending-proposal store (server-only: import from API
 * routes, never from client components). Warm-instance memory, labelled
 * honestly in the status payload — same pattern as agent-tasks. A
 * proposal is inert while pending, and approval only records the
 * decision: this bridge executes nothing and shares nothing externally
 * while the Muse connector is review-pending.
 */
const store = ((globalThis as Record<string, unknown>).__museNetworkProposals ??=
  new Map<string, MuseProposal & { owner: string }>()) as Map<
  string,
  MuseProposal & { owner: string }
>;

const MAX_PER_OWNER = 100;
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

function prune() {
  const cutoff = Date.now() - TTL_MS;
  for (const [id, p] of store) {
    if (new Date(p.createdAt).getTime() < cutoff) store.delete(id);
  }
}

const pub = (p: MuseProposal & { owner: string }): MuseProposal => {
  const { owner: _owner, ...rest } = p;
  return rest;
};

export function createMuseProposal(
  owner: string,
  host: string | null | undefined,
  kind: MuseProposalKind,
  input: MuseProposalInput,
): MuseProposal {
  prune();
  const mine = [...store.values()].filter((p) => p.owner === owner);
  if (mine.length >= MAX_PER_OWNER) {
    const oldest = mine.sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    if (oldest) store.delete(oldest.id);
  }
  const proposal: MuseProposal & { owner: string } = {
    id: randomUUID(),
    owner,
    kind,
    appId: museAppLabelForHost(host).appId,
    title: input.title,
    summary: input.summary,
    resourceType: input.resourceType,
    resourceRef: input.resourceRef,
    status: "pending",
    executed: false,
    shared: false,
    createdAt: new Date().toISOString(),
    decidedAt: null,
    note: "Pending approval — nothing runs and nothing is shared until you approve.",
  };
  store.set(proposal.id, proposal);
  return pub(proposal);
}

export function listMuseProposals(owner: string, kind: MuseProposalKind): MuseProposal[] {
  prune();
  return [...store.values()]
    .filter((p) => p.owner === owner && p.kind === kind)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(pub);
}

export function decideMuseProposal(
  owner: string,
  kind: MuseProposalKind,
  id: string,
  decision: "approve" | "deny",
): { proposal: MuseProposal } | { error: string; status: number } {
  prune();
  const p = store.get(id);
  if (!p || p.owner !== owner || p.kind !== kind) {
    return { error: "Proposal not found.", status: 404 };
  }
  if (p.status !== "pending") {
    return { error: `Already ${p.status} — a decision is final.`, status: 409 };
  }
  p.status = decision === "approve" ? "approved" : "denied";
  p.decidedAt = new Date().toISOString();
  p.note =
    decision === "deny"
      ? "Denied — nothing ran and nothing was shared."
      : kind === "task"
        ? "Approved and recorded. Not executed by the bridge: Muse review is still pending and no grant is seated."
        : "Approved and recorded. Not shared externally: Muse review is still pending and no grant is seated.";
  return { proposal: pub(p) };
}
