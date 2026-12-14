import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { parseCredentials } from "./lib/auth/credentials";
import { authenticateUser } from "./lib/auth/users";

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Пароль", type: "password" },
      },
      async authorize(input) {
        const credentials = parseCredentials(input);
        return credentials ? authenticateUser(credentials) : null;
      },
    }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});

export function accountsConfigured() {
  return Boolean(process.env.AUTH_SECRET && process.env.DATABASE_URL);
}

export async function getCurrentUserId() {
  if (!accountsConfigured()) return undefined;
  return (await auth())?.user?.id;
}
