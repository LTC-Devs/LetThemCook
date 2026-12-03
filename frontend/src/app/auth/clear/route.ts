import { NextResponse } from "next/server";
import { clearAuthCookies } from "@/lib/auth";

export async function GET() {
  await clearAuthCookies();
  return new NextResponse(null, {
    status: 307,
    headers: { Location: "/login" },
  });
}