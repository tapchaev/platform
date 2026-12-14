import { getCurrentStaff } from "../../../../lib/admin/authorization";
import { ContentManagementError } from "../../../../lib/admin/content-management";

function expectedOrigin(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const port = url.port ? `:${url.port}` : "";
  // Next normalizes loopback IPs to localhost in its route request URL.
  if (url.hostname === "localhost" && (host === `127.0.0.1${port}` || host === `[::1]${port}`)) {
    return `${url.protocol}//${host}`;
  }
  return url.origin;
}

export async function assertContentAccess(request: Request, role: "teacher" | "admin") {
  const origin = request.headers.get("origin");
  if ((origin !== null && origin !== expectedOrigin(request)) ||
      request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ContentManagementError("Запрос с другого сайта отклонён.", 403);
  }
  if (!await getCurrentStaff(role)) {
    throw new ContentManagementError("Недостаточно прав для этого действия.", 403);
  }
}

export function contentErrorResponse(error: unknown) {
  if (error instanceof ContentManagementError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  return Response.json({ error: "Управление контентом временно недоступно." }, { status: 500 });
}

export async function readContentBody(request: Request, limit: number) {
  if (Number(request.headers.get("content-length")) > limit) {
    throw new ContentManagementError("Размер запроса превышает допустимый.", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new ContentManagementError("Размер запроса превышает допустимый.", 413);
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    body.set(part, offset);
    offset += part.byteLength;
  }
  return body;
}
