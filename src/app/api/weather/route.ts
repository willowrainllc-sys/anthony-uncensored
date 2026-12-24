// TOOL-ROUTER-1 weather endpoint: coords -> Open-Meteo, no key.
import { NextRequest } from "next/server";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const lat = Number(request.nextUrl.searchParams.get("lat"));
  const lon = Number(request.nextUrl.searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon))
    return Response.json({ ok: false, error: "lat and lon required" }, { status: 400 });
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto`;
  const r = await fetch(u, { cache: "no-store" });
  if (!r.ok) return Response.json({ ok: false, error: `weather ${r.status}` }, { status: 502 });
  const j = await r.json();
  return Response.json({ ok: true, marker: "TOOL-ROUTER-1", current: j.current, daily: j.daily, timezone: j.timezone });
}
