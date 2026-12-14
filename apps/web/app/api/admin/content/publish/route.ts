import { ContentManagementError, publishAdminCandidate } from "../../../../../lib/admin/content-management";
import { assertContentAccess, contentErrorResponse, readContentBody } from "../request";

export async function POST(request: Request) {
  try {
    await assertContentAccess(request, "admin");
    const type = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (type !== "application/json") {
      throw new ContentManagementError("Укажите версию сборки.", 415);
    }
    const body = await readContentBody(request, 1024);
    let input: unknown;
    try {
      input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
    } catch {
      throw new ContentManagementError("Не удалось прочитать номер версии.", 400);
    }
    const version = typeof input === "object" && input !== null && "version" in input ? input.version : undefined;
    return Response.json(await publishAdminCandidate(version));
  } catch (error) {
    return contentErrorResponse(error);
  }
}
