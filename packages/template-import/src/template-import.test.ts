import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import XLSX from 'xlsx';
import {
  convertRawTemplateWithLlm,
  extractDocumentText,
  loadOrConvertTemplate,
  type FetchLike,
} from './index.js';

describe('@checklist/template-import', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), 'checklist-template-import-'));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('validates canonical .json directly without calling LLM', async () => {
    const jsonPath = path.join(tempDir, 'office.json');
    const canonical = {
      version: 1,
      jobTypeCode: 'OFFICE_DAILY',
      templateName: 'Daily Office Cleaning',
      defaultSourceLanguage: 'en',
      items: [
        {
          itemKey: 'vacuum_floors',
          sourceLanguage: 'en',
          sourceText: 'Vacuum all carpeted floors',
          sortOrder: 1,
        },
        {
          itemKey: 'wipe_desks',
          sourceLanguage: 'en',
          sourceText: 'Wipe desks and monitors',
          sortOrder: 2,
        },
      ],
    };
    await writeFile(jsonPath, JSON.stringify(canonical), 'utf8');

    const fetchFn = vi.fn<FetchLike>();
    const result = await loadOrConvertTemplate(jsonPath, {
      baseUrl: 'http://localhost:11434/v1',
      model: 'qwen3',
      fetchFn,
    });

    expect(result).toEqual(canonical);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('rejects invalid canonical .json with validation errors', async () => {
    const invalidPath = path.join(tempDir, 'invalid.json');
    await writeFile(
      invalidPath,
      JSON.stringify({
        version: 1,
        templateName: 'Broken Template',
        defaultSourceLanguage: 'en',
        items: [{ itemKey: 'BAD KEY!', sourceLanguage: 'en', sourceText: '', sortOrder: -1 }],
      }),
      'utf8',
    );

    await expect(loadOrConvertTemplate(invalidPath)).rejects.toThrow();
  });

  it('extracts multi-sheet .xlsx workbook into tab-separated text with sheet headers', async () => {
    const xlsxPath = path.join(tempDir, 'checklist.xlsx');
    const workbook = XLSX.utils.book_new();
    const sheet1 = XLSX.utils.aoa_to_sheet([
      ['Area', 'Task'],
      ['Lobby', 'Mop entrance floor'],
      ['', ''],
      ['Kitchen', 'Sanitize countertops'],
    ]);
    const sheet2 = XLSX.utils.aoa_to_sheet([
      ['Restroom', 'Restock paper towels'],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet1, 'Main');
    XLSX.utils.book_append_sheet(workbook, sheet2, 'Restrooms');
    XLSX.writeFile(workbook, xlsxPath);

    const extracted = await extractDocumentText(xlsxPath);
    expect(extracted.kind).toBe('raw_document');
    if (extracted.kind === 'raw_document') {
      expect(extracted.format).toBe('spreadsheet');
      expect(extracted.rawText).toContain('=== Sheet: Main ===');
      expect(extracted.rawText).toContain('Lobby\tMop entrance floor');
      expect(extracted.rawText).toContain('Kitchen\tSanitize countertops');
      expect(extracted.rawText).toContain('=== Sheet: Restrooms ===');
      expect(extracted.rawText).toContain('Restroom\tRestock paper towels');
    }
  });

  it('extracts .csv and .txt files cleanly', async () => {
    const csvPath = path.join(tempDir, 'items.csv');
    await writeFile(csvPath, 'Step,Description\n1,Empty trash bins\n2,Clean glass doors\n', 'utf8');

    const csvResult = await extractDocumentText(csvPath);
    expect(csvResult.kind).toBe('raw_document');
    if (csvResult.kind === 'raw_document') {
      expect(csvResult.format).toBe('spreadsheet');
      expect(csvResult.rawText).toContain('1\tEmpty trash bins');
      expect(csvResult.rawText).toContain('2\tClean glass doors');
    }

    const txtPath = path.join(tempDir, 'notes.txt');
    await writeFile(txtPath, '  - Sweep stairs\n  - Wipe handrails\n', 'utf8');

    const txtResult = await extractDocumentText(txtPath);
    expect(txtResult).toEqual({
      kind: 'raw_document',
      format: 'text',
      rawText: '- Sweep stairs\n  - Wipe handrails',
    });
  });

  it('converts raw text via LLM with enable_thinking:false, strips <think>/fences, applies hints, and normalizes slugs', async () => {
    let capturedBody: Record<string, unknown> | undefined;
    let capturedAuth: string | undefined;

    const llmContent = [
      '<think>Analyzing spreadsheet rows and choosing keys...</think>',
      '```json',
      JSON.stringify({
        templateName: 'LLM Guessed Name',
        defaultSourceLanguage: 'sv',
        items: [
          {
            itemKey: 'Torka Av Skrivbord!',
            sourceText: 'Torka av skrivbord',
          },
          {
            itemKey: 'Torka Av Skrivbord!',
            sourceText: 'Torka av mötesbord',
          },
        ],
      }),
      '```',
    ].join('\n');

    const fetchFn: FetchLike = async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      const headers = init?.headers as Record<string, string> | undefined;
      capturedAuth = headers?.['Authorization'];
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: llmContent } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const result = await convertRawTemplateWithLlm('Row 1: Torka av skrivbord', {
      baseUrl: 'http://llm.local/v1/',
      apiKey: 'secret-token',
      model: 'qwen3-32b',
      jobTypeCode: 'OFFICE_SV',
      templateName: 'Kontorsstädning',
      defaultSourceLanguage: 'sv',
      fetchFn,
    });

    expect(capturedAuth).toBe('Bearer secret-token');
    expect(capturedBody?.['chat_template_kwargs']).toEqual({ enable_thinking: false });
    expect(result).toEqual({
      version: 1,
      jobTypeCode: 'OFFICE_SV',
      templateName: 'Kontorsstädning',
      defaultSourceLanguage: 'sv',
      items: [
        {
          itemKey: 'torka_av_skrivbord',
          sourceLanguage: 'sv',
          sourceText: 'Torka av skrivbord',
          sortOrder: 1,
        },
        {
          itemKey: 'torka_av_skrivbord_2',
          sourceLanguage: 'sv',
          sourceText: 'Torka av mötesbord',
          sortOrder: 2,
        },
      ],
    });
  });

  it('loads and converts an .xlsx file end-to-end via loadOrConvertTemplate', async () => {
    const xlsxPath = path.join(tempDir, 'e2e.xlsx');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Task'], ['Clean windows']]), 'Tasks');
    XLSX.writeFile(wb, xlsxPath);

    const fetchFn: FetchLike = async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  version: 1,
                  templateName: 'Window Service',
                  defaultSourceLanguage: 'en',
                  items: [
                    {
                      itemKey: 'clean_windows',
                      sourceLanguage: 'en',
                      sourceText: 'Clean windows',
                      sortOrder: 1,
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const result = await loadOrConvertTemplate(xlsxPath, {
      baseUrl: 'http://llm.local/v1',
      model: 'qwen3',
      fetchFn,
    });

    expect(result.templateName).toBe('Window Service');
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.itemKey).toBe('clean_windows');
  });
});
