import { accountsConfigured, handlers } from "../../../../auth";

function unavailable() {
  return Response.json({ error: "Вход временно недоступен." }, { status: 503 });
}

export function GET(request: Parameters<typeof handlers.GET>[0]) {
  return accountsConfigured() ? handlers.GET(request) : unavailable();
}

export function POST(request: Parameters<typeof handlers.POST>[0]) {
  return accountsConfigured() ? handlers.POST(request) : unavailable();
}
