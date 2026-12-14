import { getCurrentUserId } from "../../../auth";
import { readJsonObject } from "../../../lib/auth/json-request";
import { branchPercentages, getUnmetPrerequisites } from "../../../lib/branches";
import { getProgressCatalog, type ProgressCatalog } from "../../../lib/content/progress-catalog";
import { getPublishedSnapshot, type ContentSnapshot } from "../../../lib/content/snapshots";
import { readProgress, saveProgress } from "../../../lib/db/progress";
import { parseProgressOwner, parseProgressUpdate } from "../../../lib/db/progress-rules";

export async function GET(request: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return Response.json({ error: "Войдите, чтобы просмотреть прогресс." }, { status: 401 });

  const lessonId = new URL(request.url).searchParams.get("lessonId") ?? undefined;
  try {
    const snapshot = await getPublishedSnapshot();
    const catalog = await getProgressCatalog(snapshot);
    if (lessonId !== undefined && !await lessonCanBeOpened(userId, lessonId, snapshot, catalog)) {
      return lessonNotFound();
    }
    return Response.json(await readProgress(userId, lessonId, catalog), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Прогресс временно недоступен." }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return Response.json({ error: "Войдите, чтобы сохранить прогресс." }, { status: 401 });

  const body = await readJsonObject(request);
  const expectedUserId = parseProgressOwner(body?.expectedUserId);
  if (!expectedUserId) {
    return Response.json({ error: "Не указан владелец прогресса. Обновите страницу." }, { status: 400 });
  }
  if (expectedUserId !== userId) {
    return Response.json({
      code: "account_changed",
      error: "Аккаунт изменился. Обновите страницу, чтобы продолжить.",
    }, { status: 409 });
  }
  if (typeof body?.lessonId !== "string") {
    return Response.json({ error: "Укажите урок." }, { status: 400 });
  }
  try {
    const snapshot = await getPublishedSnapshot();
    if (Object.hasOwn(body, "contentVersion") && body.contentVersion !== snapshot.version) {
      return Response.json({
        code: "content_changed",
        error: "Материалы обновились. Обновите страницу, чтобы продолжить.",
      }, { status: 409 });
    }
    const catalog = await getProgressCatalog(snapshot);
    const stepCount = catalog.lessons.get(body.lessonId)?.lesson.steps.length;
    if (stepCount === undefined || !await lessonCanBeOpened(userId, body.lessonId, snapshot, catalog)) {
      return lessonNotFound();
    }
    const update = parseProgressUpdate(body, stepCount);
    if (!update) return Response.json({ error: "Некорректный номер шага." }, { status: 400 });
    if (!await saveProgress(userId, update, catalog)) {
      return Response.json({ error: "Сначала выполните предыдущий шаг." }, { status: 409 });
    }
    return Response.json(await readProgress(userId, update.lessonId, catalog));
  } catch {
    return Response.json({ error: "Не удалось сохранить прогресс. Попробуйте ещё раз." }, { status: 503 });
  }
}
async function lessonCanBeOpened(
  userId: string, lessonId: string, snapshot: ContentSnapshot, catalog: ProgressCatalog,
) {
  const entry = catalog.lessons.get(lessonId);
  if (!entry) return false;
  const summary = snapshot.manifest.branches.find(({ id }) => id === entry.branchId);
  if (!summary?.contentRef) return false;
  if (!summary.prerequisites.length) return true;
  const progress = await readProgress(userId, undefined, catalog);
  return getUnmetPrerequisites(summary.prerequisites, branchPercentages(progress.branches)).length === 0;
}

function lessonNotFound() {
  return Response.json({ error: "Урок не найден." }, { status: 404 });
}

