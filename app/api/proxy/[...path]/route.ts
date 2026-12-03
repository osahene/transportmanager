import { NextRequest } from "next/server";
import { proxyToBackend } from "@/app/lib/bff/server";

/** Authenticated pass-through to the Django API: /api/proxy/cars/ -> {BACKEND_URL}/cars/ */
type Ctx = { params: Promise<{ path: string[] }> };

const handle = async (req: NextRequest, { params }: Ctx) => proxyToBackend(req, (await params).path);

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
