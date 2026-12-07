import { NextRequest, NextResponse } from 'next/server';
import { auth } from "@/auth"
import { PDFParse } from 'pdf-parse';
import { consume, tooManyRequests } from "@/lib/rate-limit"

/** Same limit as the uploader in the browser */
const MAX_BYTES = 10 * 1024 * 1024

/**
 * PDF text extraction. (The uploader now reads files in the browser, so the app itself
 * doesn't call this; it's kept for compatibility, with the same limits as everything else.)
 */
export async function POST(req: NextRequest) {
  try {
    // Require an authenticated session
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 })
    }

    const formData = await req.formData();
    const file = formData.get('file');

    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'That file is too large. The maximum size is 10 MB.' }, { status: 413 });
    }

    const limit = await consume("parseFile", session.user.id ?? session.user.email ?? "")
    if (!limit.ok) return tooManyRequests(limit)

    const buffer = Buffer.from(await file.arrayBuffer());

    // pdf-parse v2: class-based API; always destroy() to free memory
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return NextResponse.json({ text: result.text });
    } finally {
      await parser.destroy();
    }
  } catch (error) {
    // console.error('PDF parse error:', error);
    return NextResponse.json({ error: 'Failed to parse PDF' }, { status: 500 });
  }
}
