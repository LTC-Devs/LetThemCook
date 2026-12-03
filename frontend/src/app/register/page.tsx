export const instant = false;

import { redirect } from "next/navigation";
import { getAuthToken } from "@/lib/auth";
import AuthForm from "@/components/auth/AuthForm";

export default async function RegisterPage() {
  const token = await getAuthToken();
  if (token) {
    redirect("/");
  }
  return <AuthForm initialMode="register" />;
}