import { NextRequest } from "next/server";
import { signOut } from "@/app/lib/bff/server";

export async function POST(req: NextRequest) {
  return signOut(req);
}
