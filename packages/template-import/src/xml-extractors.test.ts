import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  convertRawTemplateWithLlm,
  extractDocxTextFromBuffer,
  extractOdfTextFromBuffer,
  parseTemplateBuffer,
  type FetchLike,
} from './index.js';

function createZipBuffer(entries: Array<{ name: string; content: string; deflate?: boolean }>): Buffer {
  const localChunks: Buffer[] = [];
  const cdChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const raw = Buffer.from(entry.content, 'utf8');
    const data = entry.deflate ? deflateRawSync(raw) : raw;
    const method = entry.deflate ? 8 : 0;

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt32LE(data.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);

    localChunks.push(lfh, nameBuf, data);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);

    cdChunks.push(cd, nameBuf);
    offset += lfh.length + nameBuf.length + data.length;
  }

  const cdBuf = Buffer.concat(cdChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localChunks, cdBuf, eocd]);
}

describe('@checklist/template-import xml & buffer extractors', () => {
  it('extracts paragraphs from compressed .docx word/document.xml', () => {
    const docx = createZipBuffer([
      {
        name: 'word/document.xml',
        deflate: true,
        content: `<?xml version="1.0" encoding="UTF-8"?>
          <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
            <w:body>
              <w:p><w:r><w:t>Kök</w:t></w:r></w:p>
              <w:p><w:r><w:t>Rengör diskho &amp; kranar</w:t></w:r></w:p>
              <w:p><w:r><w:t>Badrum</w:t></w:r></w:p>
              <w:p><w:r><w:t>Putsa speglar</w:t></w:r></w:p>
            </w:body>
          </w:document>`,
      },
    ]);

    const text = extractDocxTextFromBuffer(docx, 'hem.docx');
    expect(text).toBe('Kök\nRengör diskho & kranar\nBadrum\nPutsa speglar');
  });

  it('extracts headings and paragraphs from .odp content.xml', () => {
    const odp = createZipBuffer([
      {
        name: 'content.xml',
        deflate: false,
        content: `<?xml version="1.0" encoding="UTF-8"?>
          <office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
            <office:body><office:presentation>
              <text:h>Alla rum</text:h>
              <text:p>Dammsug golv</text:p>
              <text:p>Våttorka golv</text:p>
            </office:presentation></office:body>
          </office:document-content>`,
      },
    ]);

    const text = extractOdfTextFromBuffer(odp, 'checklista.odp');
    expect(text).toBe('Alla rum\nDammsug golv\nVåttorka golv');
  });

  it('prefixes section slugs on duplicate tasks across rooms and parses buffers via LLM', async () => {
    const docx = createZipBuffer([
      {
        name: 'word/document.xml',
        deflate: true,
        content: '<w:document><w:body><w:p><w:r><w:t>Vardagsrum: Putsa speglar</w:t></w:r></w:p></w:body></w:document>',
      },
    ]);

    const fetchFn: FetchLike = async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        messages: Array<{ content: string }>;
      };
      expect(body.messages[1]?.content).toContain('OFFICE');
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  templateName: 'Kontor',
                  defaultSourceLanguage: 'sv',
                  jobTypeCodes: ['OFFICE', 'HOME'],
                  items: [
                    { itemKey: 'putsar_speglar', sectionName: 'Vardagsrum', sourceText: 'Putsar speglar' },
                    { itemKey: 'putsar_speglar', sectionName: 'Sovrum', sourceText: 'Putsar speglar' },
                    { itemKey: 'empty', sectionName: 'Kök', sourceText: '   ' },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const parsed = await parseTemplateBuffer(docx, 'kontor.docx', {
      baseUrl: 'http://llm.local/v1',
      model: 'qwen4',
      availableJobTypes: [{ code: 'OFFICE', name: 'Kontorsstädning' }],
      fetchFn,
    });

    expect(parsed.extractedFormat).toBe('docx');
    expect(parsed.draft.jobTypeCodes).toEqual(['OFFICE', 'HOME']);
    expect(parsed.draft.items).toEqual([
      {
        itemKey: 'vardagsrum_putsar_speglar',
        sectionName: 'Vardagsrum',
        sourceLanguage: 'sv',
        sourceText: 'Putsar speglar',
        sortOrder: 1,
      },
      {
        itemKey: 'sovrum_putsar_speglar',
        sectionName: 'Sovrum',
        sourceLanguage: 'sv',
        sourceText: 'Putsar speglar',
        sortOrder: 2,
      },
    ]);

    const direct = await convertRawTemplateWithLlm('raw', {
      baseUrl: 'http://llm.local/v1',
      model: 'qwen4',
      availableJobTypes: [{ code: 'OFFICE', name: 'Kontorsstädning' }],
      fetchFn,
    });
    expect(direct.items).toHaveLength(2);
  });

  it('falls back to OpenRouter endpoint when primary LLM fails or times out', async () => {
    const docx = createZipBuffer([
      {
        name: 'word/document.xml',
        deflate: true,
        content: '<w:document><w:body><w:p><w:r><w:t>Kök: Torka bänk</w:t></w:r></w:p></w:body></w:document>',
      },
    ]);

    const calls: string[] = [];
    const fetchFn: FetchLike = async (url, init) => {
      calls.push(url);
      if (url.startsWith('http://192.168.2.5:9931')) {
        return new Response(JSON.stringify({ error: 'busy' }), { status: 503 });
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      expect(body['reasoning']).toEqual({ enabled: false });
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  templateName: 'Fallback Kontor',
                  defaultSourceLanguage: 'sv',
                  items: [{ itemKey: 'torka_bank', sectionName: 'Kök', sourceText: 'Torka bänk' }],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const parsed = await parseTemplateBuffer(docx, 'kontor.docx', {
      baseUrl: 'http://192.168.2.5:9931/v1',
      model: 'Qwen4-35B-Quality',
      fallback: {
        baseUrl: 'https://openrouter.ai/api/v1',
        apiKey: 'or-key',
        model: 'qwen/qwen4-35b-a3b',
      },
      fetchFn,
    });

    expect(calls).toEqual([
      'http://192.168.2.5:9931/v1/chat/completions',
      'https://openrouter.ai/api/v1/chat/completions',
    ]);
    expect(parsed.draft.templateName).toBe('Fallback Kontor');
    expect(parsed.draft.items[0]?.sectionName).toBe('Kök');
  });
});
