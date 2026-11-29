import { NextRequest, NextResponse } from "next/server";
import { resetPassword } from "@/api/password-reset";
import { readJsonBody } from "@/lib/request-body";

/** POST /api/auth/reset-password: público, define la contraseña con un token de un solo uso. */
export async function POST(request: NextRequest) {
  const parsed = await readJsonBody<{ token?: unknown; nueva?: unknown }>(request);
  if (!parsed.ok) return parsed.response;

  const result = await resetPassword({
    token: parsed.body.token,
    nueva: parsed.body.nueva,
  });

  return NextResponse.json(result.body, { status: result.status });
}
