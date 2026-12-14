import { buildAdminCandidate, ContentManagementError, parseContentUpload, uploadLimit } from "../../../../../lib/admin/content-management";
import { assertContentAccess, contentErrorResponse, readContentBody } from "../request";

export async function POST(request: Request) {
  try {
    await assertContentAccess(request, "teacher");
    const body = await readContentBody(request, uploadLimit);
    if (body.byteLength === 0) return Response.json(await buildAdminCandidate());

    const type = request.headers.get("content-type");
    if (!type?.toLowerCase().startsWith("multipart/form-data;")) {
      throw new ContentManagementError("Загрузите материалы через форму.", 415);
    }
    let form: FormData;
    try {
      form = await new Response(body, { headers: { "content-type": type } }).formData();
    } catch {
      throw new ContentManagementError("Не удалось прочитать форму загрузки.", 400);
    }
    return Response.json(await buildAdminCandidate(await parseContentUpload(form)));
  } catch (error) {
    return contentErrorResponse(error);
  }
}
