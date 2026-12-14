import { createHash } from "node:crypto";
import { getCurrentUserId } from "../../../auth";
import { readJsonObject } from "../../../lib/auth/json-request";
import { getLessonStepCount, readProgress } from "../../../lib/db/progress";
import { parseProgressOwner } from "../../../lib/db/progress-rules";
import { getMentorAnswer } from "../../../lib/mentor/gateway";
import { issueHintToken, verifyHintToken } from "../../../lib/mentor/hint-token";
import { parseMentorInput } from "../../../lib/mentor/policy";
import { MentorProviderError } from "../../../lib/mentor/provider";
import { commitMentorQuota, consumeMentorQuota, refundMentorQuota } from "../../../lib/mentor/quota";

const maxRequestBytes = 8_192;

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  let reservationId: string | undefined;
  try {
    const userId = await getCurrentUserId();
    if (!userId) return json({ code: "session_required", error: "Войдите, чтобы спросить наставника." }, 401);

    const body = await readJsonObject(request, maxRequestBytes);
    const expectedUserId = parseProgressOwner(body?.expectedUserId);
    if (!expectedUserId) {
      return json({ code: "invalid_input", error: "Не указан владелец запроса. Обновите страницу." }, 400);
    }
    if (expectedUserId !== userId) {
      return json({ code: "account_changed", error: "Аккаунт изменился. Обновите страницу, чтобы продолжить." }, 409);
    }

    const parsed = parseMentorInput(body);
    if (!parsed.ok) {
      const error = parsed.code === "blocked_input"
        ? "Переформулируйте вопрос по уроку и уберите из него и вывода команды закрытые данные."
        : "Проверьте номер шага, уровень подсказки и длину вопроса.";
      return json({ code: parsed.code, error }, 400);
    }

    const input = parsed.input;
    const stepCount = getLessonStepCount(input.lessonId);
    if (stepCount === undefined) return json({ code: "lesson_not_found", error: "Урок не найден." }, 404);
    if (input.step >= stepCount) {
      return json({ code: "invalid_step", error: "Некорректный номер шага." }, 400);
    }

    const progress = await readProgress(userId, input.lessonId);
    const position = progress.lesson?.position ?? 0;
    if (position !== input.step) {
      return json({ code: "step_changed", error: "Текущий шаг изменился. Обновите страницу." }, 409);
    }

    const hintToken = typeof body?.hintToken === "string" ? body.hintToken : undefined;
    if (input.level !== 1 && !verifyHintToken(hintToken, userId, input, input.level)) {
      return json({ code: "hint_sequence_required", error: "Начните с первой подсказки для этого вопроса." }, 409);
    }

    const isSolution = input.level === 4;
    const quota = isSolution && hintToken
      ? await consumeMentorQuota(userId, 3, createHash("sha256").update(hintToken).digest("hex"))
      : await consumeMentorQuota(userId);
    if (!quota.allowed) {
      const error = quota.limit.endsWith("_minute")
        ? "Слишком много запросов. Попробуйте через минуту."
        : "Дневной лимит подсказок исчерпан.";
      return json({ code: "quota_exceeded", error, limit: quota.limit, remainingDaily: quota.remainingDaily }, 429);
    }
    if ("solution" in quota) {
      return quota.solution
        ? json({ ...quota.solution, remainingDaily: quota.remainingDaily })
        : json({ code: "solution_pending", error: "Решение уже готовится. Попробуйте ещё раз через несколько секунд." }, 409);
    }

    reservationId = quota.reservationId;

    const { answer, source, solutionAvailable } = await getMentorAnswer(input, {
      completedLessons: progress.linux.completedLessons, position,
    });
    const citation = source && { href: source.href, title: source.title, step: source.step, endStep: source.endStep };

    if (isSolution) {
      if (!citation) {
        await refundMentorQuota(reservationId);
        return json({ code: "solution_unavailable", error: answer }, 422);
      }
      const solution = { answer, source: citation };
      if (!await commitMentorQuota(reservationId, solution)) throw new Error("Mentor reservation expired");
      return json({ ...solution, remainingDaily: quota.remainingDaily });
    }

    const nextLevel = input.level === 1 ? 2 : input.level === 2 ? 3 : solutionAvailable ? 4 : undefined;
    const nextHintToken = source && nextLevel ? issueHintToken(userId, input, nextLevel) : undefined;
    if (!await commitMentorQuota(reservationId)) throw new Error("Mentor reservation expired");
    return json({
      answer,
      source: citation,
      remainingDaily: quota.remainingDaily,
      nextHintToken,
    });
  } catch (error) {
    if (reservationId) {
      await refundMentorQuota(reservationId).catch(() => undefined);
    }
    return error instanceof MentorProviderError
      ? json({ code: "mentor_unavailable", error: error.message }, 503)
      : json({ code: "mentor_unavailable", error: "Наставник временно недоступен. Попробуйте ещё раз." }, 503);
  }
}
