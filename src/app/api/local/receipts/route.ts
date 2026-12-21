import fs from "node:fs";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import {
  DEMO_MODE_COOKIE,
  DEMO_SID_COOKIE,
  isLocalMode,
  sanitizeDemoNamespace,
} from "@/lib/local/config";
import { resolveSafeReceiptPath } from "@/lib/local/store";

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
};

function resolveReceiptContext(request: NextRequest): { allowed: boolean; namespace?: string } {
  if (isLocalMode()) {
    return { allowed: true };
  }
  const isDemo = request.cookies.get(DEMO_MODE_COOKIE)?.value === "1";
  if (!isDemo) {
    return { allowed: false };
  }
  const sid = request.cookies.get(DEMO_SID_COOKIE)?.value;
  return {
    allowed: true,
    namespace: sanitizeDemoNamespace(sid) ?? "demo-shared",
  };
}

export async function GET(request: NextRequest) {
  const ctx = resolveReceiptContext(request);
  if (!ctx.allowed) {
    return NextResponse.json({ error: "Disabled outside Local or Demo Mode" }, { status: 403 });
  }

  const relPath = request.nextUrl.searchParams.get("path") ?? "";
  const safeTarget = resolveSafeReceiptPath(relPath, ctx.namespace);
  if (!safeTarget || !fs.existsSync(safeTarget)) {
    return NextResponse.json({ error: "Foto struk tidak ditemukan." }, { status: 404 });
  }

  const bytes = fs.readFileSync(safeTarget);
  const ext = path.extname(safeTarget).toLowerCase();
  const contentType = MIME_BY_EXT[ext] ?? "application/octet-stream";

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=300",
    },
  });
}

export async function POST(request: NextRequest) {
  const ctx = resolveReceiptContext(request);
  if (!ctx.allowed) {
    return NextResponse.json({ error: "Disabled outside Local or Demo Mode" }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const relPath = String(formData.get("path") ?? "");
    const file = formData.get("file") as File | null;

    if (!relPath || !file) {
      return NextResponse.json({ error: "Path dan file struk wajib disertakan." }, { status: 400 });
    }

    const safeTarget = resolveSafeReceiptPath(relPath, ctx.namespace);
    if (!safeTarget) {
      return NextResponse.json({ error: "Path file struk tidak valid." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    fs.mkdirSync(path.dirname(safeTarget), { recursive: true });
    fs.writeFileSync(safeTarget, buffer);

    return NextResponse.json({ path: relPath, size: buffer.length }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan foto struk." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const ctx = resolveReceiptContext(request);
  if (!ctx.allowed) {
    return NextResponse.json({ error: "Disabled outside Local or Demo Mode" }, { status: 403 });
  }

  try {
    const body = (await request.json()) as { paths?: string[] };
    const paths = Array.isArray(body.paths) ? body.paths : [];

    for (const relPath of paths) {
      const safeTarget = resolveSafeReceiptPath(relPath, ctx.namespace);
      if (safeTarget && fs.existsSync(safeTarget)) {
        fs.unlinkSync(safeTarget);
      }
    }

    return NextResponse.json({ removed: paths });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus foto struk." },
      { status: 500 }
    );
  }
}
