import { resolveSession } from "./session";
import {
  MUSE_NETWORK_MARKER,
  MUSE_NETWORK_STATUS,
  validateMuseProposal,
  type MuseProposalKind,
} from "./muse-network-protocol";
import {
  createMuseProposal,
  decideMuseProposal,
  listMuseProposals,
} from "./muse-network-store";

/**
 * MUSE-NETWORK-1 shared handler for /api/muse-network/tasks and
 * /api/muse-network/share. Signed-in session required; proposals start
 * pending; PATCH {id, decision:"approve"|"deny"} records the decision.
 * Nothing executes and nothing is shared externally (review pending).
 */
export function museProposalHandlers(kind: MuseProposalKind) {
  async function GET(request: Request) {
    const session = await resolveSession(request.headers);
    if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
    return Response.json({
      ok: true,
      marker: MUSE_NETWORK_MARKER,
      connectorStatus: MUSE_NETWORK_STATUS,
      kind,
      proposals: listMuseProposals(session.ownerKey, kind),
    });
  }

  async function POST(request: Request) {
    const session = await resolveSession(request.headers);
    if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
    const body = await request.json().catch(() => null);
    const result = validateMuseProposal(kind, body);
    if ("error" in result) return Response.json({ error: result.error }, { status: 400 });
    const proposal = createMuseProposal(
      session.ownerKey,
      request.headers.get("host"),
      kind,
      result.input,
    );
    return Response.json(
      { ok: true, marker: MUSE_NETWORK_MARKER, proposal },
      { status: 201 },
    );
  }

  async function PATCH(request: Request) {
    const session = await resolveSession(request.headers);
    if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      decision?: string;
    };
    if (!body.id || (body.decision !== "approve" && body.decision !== "deny")) {
      return Response.json(
        { error: 'Send {id, decision:"approve"|"deny"}.' },
        { status: 400 },
      );
    }
    const result = decideMuseProposal(session.ownerKey, kind, body.id, body.decision);
    if ("error" in result) {
      return Response.json({ error: result.error }, { status: result.status });
    }
    return Response.json({ ok: true, marker: MUSE_NETWORK_MARKER, proposal: result.proposal });
  }

  return { GET, POST, PATCH };
}
