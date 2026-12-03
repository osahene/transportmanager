import { NextRequest } from "next/server";
import { json, signIn } from "@/app/lib/bff/server";

/**
 * Google sign-in. The browser posts the Google ID token; Django verifies it and
 * checks the e-mail belongs to an active manager/administrator staff record.
 * Tokens go into httpOnly cookies - the response only contains the user.
 */
export async function POST(req: NextRequest) {
  const { credential } = await req.json().catch(() => ({}));
  if (!credential) return json({ detail: "Missing Google credential." }, 400);
  return signIn(req, "/account/google/", { credential });
}
