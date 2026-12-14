import { AccountForm } from "../../components/account-form";

export const metadata = { title: "Вход · Древо Инженера" };

export default function LoginPage() {
  return <AccountForm mode="login" />;
}
