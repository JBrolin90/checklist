import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import XLSX from 'xlsx';

const execFileAsync = promisify(execFile);

const SPREADSHEET_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv', '.ods']);
const TEXT_EXTENSIONS = new Set(['.txt', '.md']);
const PDF_MAX_BUFFER_BYTES = 20 * 1024 * 1024;

export type RawDocumentFormat = 'spreadsheet' | 'pdf' | 'text';

export type ExtractedDocument =
  | { kind: 'canonical_json'; rawText: string }
  | { kind: 'raw_document'; rawText: string; format: RawDocumentFormat };

function normalizeCell(cell: unknown): string {
  if (cell === null || cell === undefined) {
    return '';
  }
  return String(cell).replace(/\s+/g, ' ').trim();
}

function extractSpreadsheetText(filePath: string): string {
  const workbook = XLSX.readFile(filePath);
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
    throw new Error(`Spreadsheet "${filePath}" contains no non-empty rows.`);
  }
  return rawText;
}

async function extractPdfText(filePath: string): Promise<string> {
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

export async function extractDocumentText(filePath: string): Promise<ExtractedDocument> {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === '.json') {
    const rawText = await readFile(filePath, 'utf8');
    return { kind: 'canonical_json', rawText };
  }

  if (SPREADSHEET_EXTENSIONS.has(ext)) {
    const rawText = extractSpreadsheetText(filePath);
    return { kind: 'raw_document', rawText, format: 'spreadsheet' };
  }

  if (ext === '.pdf') {
    const rawText = await extractPdfText(filePath);
    return { kind: 'raw_document', rawText, format: 'pdf' };
  }

  if (TEXT_EXTENSIONS.has(ext)) {
    const rawText = (await readFile(filePath, 'utf8')).trim();
    if (rawText.length === 0) {
      throw new Error(`Text file "${filePath}" is empty.`);
    }
    return { kind: 'raw_document', rawText, format: 'text' };
  }

  throw new Error(
    `Unsupported template file extension "${ext || '(none)'}" for "${filePath}". Supported formats: .json, .xlsx, .xls, .csv, .ods, .pdf, .txt, .md.`,
  );
}
