import { accountsConfigured } from "../../../auth";
import { parseCredentials } from "../../../lib/auth/credentials";
import { registerUser } from "../../../lib/auth/users";
import { readJsonObject } from "../../../lib/auth/json-request";

export async function POST(request: Request) {
  if (!accountsConfigured()) {
    return Response.json({ error: "Регистрация временно недоступна." }, { status: 503 });
  }

  const credentials = parseCredentials(await readJsonObject(request));
  if (!credentials) {
    return Response.json({ error: "Укажите email и пароль длиной от 12 до 128 символов." }, { status: 400 });
  }

  try {
    if (!await registerUser(credentials)) {
      return Response.json({ error: "Не удалось создать аккаунт. Попробуйте войти." }, { status: 409 });
    }
    return Response.json({ ok: true }, { status: 201 });
  } catch {
    return Response.json({ error: "Регистрация временно недоступна." }, { status: 503 });
  }
}
