import { NextRequest, NextResponse } from "next/server";
import { resolveServerBackendBase } from "@/lib/backendUrl";

const BACKEND_INTERNAL_BASE = resolveServerBackendBase();

const HOP_BY_HOP_AND_FORWARDED_HEADERS = new Set([
  "host",
  "connection",
  "transfer-encoding",
  "content-length",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-for",
]);

async function proxyRequest(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;

  if (
    !Array.isArray(path) ||
    path.length === 0 ||
    path.some((seg) => !seg || seg === "." || seg === ".." || seg.includes("/") || seg.includes("\\"))
  ) {
    return NextResponse.json({ error: "Invalid proxy path" }, { status: 400 });
  }

  const baseUrl = new URL(`${BACKEND_INTERNAL_BASE.replace(/\/$/, "")}/`);
  const pathStr = path.join("/");
  const search = request.nextUrl.search;
  const targetUrl = new URL(`api/${pathStr}${search}`, baseUrl);

  if (targetUrl.origin !== baseUrl.origin || !targetUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Invalid proxy target" }, { status: 400 });
  }

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_AND_FORWARDED_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  if (process.env.STUDIO_API_KEY) {
    headers.set("X-Studio-Api-Key", process.env.STUDIO_API_KEY);
  }

  const body =
    ["GET", "HEAD"].includes(request.method) ? undefined : await request.blob();

  try {
    const response = await fetch(targetUrl.toString(), {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
    });

    const responseHeaders = new Headers();
    response.headers.forEach((value, key) => {
      if (!["content-encoding", "transfer-encoding"].includes(key.toLowerCase())) {
        responseHeaders.set(key, value);
      }
    });

    return new NextResponse(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      {
        error: "Internal Backend Service Unavailable",
      },
      { status: 502 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const DELETE = proxyRequest;
export const PATCH = proxyRequest;
export const HEAD = proxyRequest;
