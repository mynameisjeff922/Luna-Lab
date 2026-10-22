import { parseStatement, type PositionedText, type StatementLine } from "@/lib/statement-parser";

/**
 * Reads a statement PDF in the browser with pdf.js and hands its text to
 * `parseStatement`. Nothing is uploaded: the file, its password and its text
 * stay on this device; only the rows you save are sent, to your own Sheet.
 *
 * pdf.js is loaded on demand (it's large) and only ever from the import
 * dialog, so it never lands in any other page's bundle.
 */

export class StatementPasswordError extends Error {
  constructor(readonly incorrect: boolean) {
    super(incorrect ? "That password didn't open the statement." : "This statement is password-protected.");
  }
}

// pdf.js reports a missing or wrong password as a PasswordException with
// code 1 (needed) or 2 (incorrect).
const INCORRECT_PASSWORD = 2;

export interface ReadStatement {
  lines: StatementLine[];
  pages: number;
}

export async function readStatementPdf(file: File, password?: string): Promise<ReadStatement> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();

  const data = new Uint8Array(await file.arrayBuffer());
  let doc;
  try {
    doc = await pdfjs.getDocument({ data, password: password || undefined }).promise;
  } catch (error) {
    if ((error as { name?: string }).name === "PasswordException") {
      throw new StatementPasswordError((error as { code?: number }).code === INCORRECT_PASSWORD);
    }
    throw error;
  }

  try {
    const pages: PositionedText[][] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const { items } = await (await doc.getPage(p)).getTextContent();
      pages.push(
        items.flatMap((item) =>
          "str" in item ? [{ str: item.str, x: item.transform[4], y: item.transform[5] }] : [],
        ),
      );
    }
    return { lines: parseStatement(pages), pages: doc.numPages };
  } finally {
    void doc.destroy();
  }
}
