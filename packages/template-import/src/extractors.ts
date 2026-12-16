import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import XLSX from 'xlsx';
import { extractDocxTextFromBuffer, extractOdfTextFromBuffer } from './xml-extractors.js';

const execFileAsync = promisify(execFile);

const SPREADSHEET_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv', '.ods']);
const TEXT_EXTENSIONS = new Set(['.txt', '.md']);
const PDF_MAX_BUFFER_BYTES = 20 * 1024 * 1024;

export type RawDocumentFormat = 'spreadsheet' | 'pdf' | 'docx' | 'odf' | 'text';

export type ExtractedDocument =
  | { kind: 'canonical_json'; rawText: string }
  | { kind: 'raw_document'; rawText: string; format: RawDocumentFormat };

function normalizeCell(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  return String(cell).replace(/\s+/g, ' ').trim();
}

function extractSpreadsheetFromBuffer(buffer: Buffer, label: string): string {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetBlocks: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    const formattedLines: string[] = [];
    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      const cells = row.map(normalizeCell);
      if (cells.every((c) => c.length === 0)) continue;
      formattedLines.push(cells.join('\t'));
    }

    if (formattedLines.length > 0) {
      sheetBlocks.push(`=== Sheet: ${sheetName} ===\n${formattedLines.join('\n')}`);
    }
  }

  const rawText = sheetBlocks.join('\n\n').trim();
  if (rawText.length === 0) {
    throw new Error(`Spreadsheet "${label}" contains no non-empty rows.`);
  }
  return rawText;
}

async function extractPdfTextFromFile(filePath: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync('pdftotext', ['-layout', filePath, '-'], {
      maxBuffer: PDF_MAX_BUFFER_BYTES,
    });
    const text = stdout.trim();
    if (text.length === 0) {
      throw new Error(`PDF "${filePath}" produced no extractable text.`);
    }
    return text;
  } catch (err: unknown) {
    const nodeErr = err as NodeJS.ErrnoException & { stderr?: string };
    if (nodeErr.code === 'ENOENT') {
      throw new Error(
        `Failed to extract PDF "${filePath}": "pdftotext" is not installed or not in PATH (install poppler-utils).`,
      );
    }
    const detail = nodeErr.stderr?.trim() || nodeErr.message || String(err);
    throw new Error(`Failed to extract PDF "${filePath}" via pdftotext: ${detail}`);
  }
}

async function extractPdfTextFromBuffer(buffer: Buffer, filename: string): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'checklist-pdf-'));
  const tempPdf = path.join(dir, path.basename(filename) || 'upload.pdf');
  try {
    await writeFile(tempPdf, buffer);
    return await extractPdfTextFromFile(tempPdf);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function extractDocumentTextFromBuffer(
  buffer: Buffer,
  filename: string,
): Promise<ExtractedDocument> {
  const ext = path.extname(filename).toLowerCase();

  if (ext === '.json') {
    return { kind: 'canonical_json', rawText: buffer.toString('utf8') };
  }
  if (SPREADSHEET_EXTENSIONS.has(ext)) {
    return {
      kind: 'raw_document',
      rawText: extractSpreadsheetFromBuffer(buffer, filename),
      format: 'spreadsheet',
    };
  }
  if (ext === '.docx') {
    return {
      kind: 'raw_document',
      rawText: extractDocxTextFromBuffer(buffer, filename),
      format: 'docx',
    };
  }
  if (ext === '.odp' || ext === '.odt') {
    return {
      kind: 'raw_document',
      rawText: extractOdfTextFromBuffer(buffer, filename),
      format: 'odf',
    };
  }
  if (ext === '.pdf') {
    return {
      kind: 'raw_document',
      rawText: await extractPdfTextFromBuffer(buffer, filename),
      format: 'pdf',
    };
  }
  if (TEXT_EXTENSIONS.has(ext)) {
    const rawText = buffer.toString('utf8').trim();
    if (rawText.length === 0) {
      throw new Error(`Text file "${filename}" is empty.`);
    }
    return { kind: 'raw_document', rawText, format: 'text' };
  }

  throw new Error(
    `Unsupported template file extension "${ext || '(none)'}" for "${filename}". Supported formats: .json, .pdf, .docx, .odp, .odt, .xlsx, .xls, .csv, .ods, .txt, .md.`,
  );
}

export async function extractDocumentText(filePath: string): Promise<ExtractedDocument> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pdf') {
    return {
      kind: 'raw_document',
      rawText: await extractPdfTextFromFile(filePath),
      format: 'pdf',
    };
  }
  const buffer = await readFile(filePath);
  return extractDocumentTextFromBuffer(buffer, filePath);
}
