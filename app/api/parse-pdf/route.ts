import { NextRequest, NextResponse } from 'next/server';
import { auth } from "@/auth"
import { PDFParse } from 'pdf-parse';

export async function POST(req: NextRequest) {
  try {
    // Require an authenticated session
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 })
    }

    const formData = await req.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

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
