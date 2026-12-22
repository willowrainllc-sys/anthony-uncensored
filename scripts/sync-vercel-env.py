#!/usr/bin/env python3
"""Sync selected .env values to a Vercel project's Production environment.

This script lives in the repo but contains NO secrets: it reads them from the
local .env at run time and sends them straight to the Vercel REST API using the
VERCEL_TOKEN you provide. It never prints secret values.

Usage:
  VERCEL_TOKEN=xxxxxxxx python3 scripts/sync-vercel-env.py \
      [PROJECT] [TEAM_ID_OR_SLUG]

  PROJECT defaults to ideavo-project-cmxek0fte178kqq06nu29x1el
  TEAM_ID_OR_SLUG is optional (required if the project lives under a team).

After it succeeds, trigger a redeploy (Vercel dashboard: Deployments ->
latest -> Redeploy) because environment changes only apply to new deployments.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

KEYS = [
    "DATABASE_URL",
    "IDEAVO_API_KEY",
    "IDEAVO_BASE_URL",
    "IDEAVO_MODEL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "BETTER_AUTH_TRUSTED_ORIGINS",
]

DEFAULT_PROJECT = "ideavo-project-cmxek0fte178kqq06nu29x1el"
ROOT = Path(__file__).resolve().parent.parent


def read_env() -> dict[str, str]:
    values: dict[str, str] = {}
    env_path = ROOT / ".env"
    for raw in env_path.read_text().splitlines():
        line = raw.rstrip("\n")
        if not line or line.lstrip().startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def redact(text: str, secret: str) -> str:
    return text.replace(secret, "***") if secret else text


def upsert(token: str, project: str, team: str | None, key: str, value: str) -> None:
    query = {"upsert": "true"}
    if team:
        query["slug" if not team.startswith("team_") else "teamId"] = team
    url = (
        f"https://api.vercel.com/v10/projects/{urllib.parse.quote(project)}/env?"
        + urllib.parse.urlencode(query)
    )
    payload = json.dumps(
        {"key": key, "value": value, "type": "encrypted", "target": ["production"]}
    ).encode()
    req = urllib.request.Request(
        url,
        data=payload,
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            print(f"  {key}: HTTP {resp.status} OK")
    except urllib.error.HTTPError as err:
        body = err.read().decode(errors="replace")
        print(f"  {key}: HTTP {err.code} FAILED -> {redact(body[:300], value)}")
        raise SystemExit(1)
    except urllib.error.URLError as err:
        print(f"  {key}: NETWORK ERROR -> {err.reason}")
        raise SystemExit(1)


def main() -> None:
    token = os.environ.get("VERCEL_TOKEN", "").strip()
    if not token:
        print("ERROR: VERCEL_TOKEN is not set. Provide a Vercel access token with")
        print("       access to the target project/team (scope: deploy/env write).")
        raise SystemExit(2)

    args = sys.argv[1:]
    project = args[0] if args else DEFAULT_PROJECT
    team = args[1] if len(args) > 1 else None

    values = read_env()
    missing = [k for k in KEYS if not values.get(k)]
    if missing:
        print("ERROR: missing in .env: " + ", ".join(missing))
        raise SystemExit(2)

    print(f"Syncing {len(KEYS)} variables to project '{project}' (production)...")
    for key in KEYS:
        upsert(token, project, team, key, values[key])
    print("\nDone. Now redeploy so the new values take effect:")
    print("  Vercel dashboard -> Deployments -> latest -> Redeploy")
    print("Then verify: https://anthonyuncensored.com/api/health")


if __name__ == "__main__":
    main()
