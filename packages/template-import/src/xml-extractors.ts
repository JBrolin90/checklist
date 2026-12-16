import { inflateRawSync } from 'node:zlib';

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LFH_SIG = 0x04034b50;

function findZipEntry(buffer: Buffer, targetName: string): Buffer | null {
  const minOffset = Math.max(0, buffer.length - 65_557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minOffset; i -= 1) {
    if (buffer.readUInt32LE(i) === EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP archive: End of Central Directory not found.');
  }

  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  let cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  for (let idx = 0; idx < entryCount && cdOffset + 46 <= buffer.length; idx += 1) {
    if (buffer.readUInt32LE(cdOffset) !== CD_SIG) {
      throw new Error('Invalid ZIP archive: corrupt Central Directory header.');
    }
    const method = buffer.readUInt16LE(cdOffset + 10);
    const compressedSize = buffer.readUInt32LE(cdOffset + 20);
    const nameLen = buffer.readUInt16LE(cdOffset + 28);
    const extraLen = buffer.readUInt16LE(cdOffset + 30);
    const commentLen = buffer.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buffer.readUInt32LE(cdOffset + 42);
    const name = buffer.toString('utf8', cdOffset + 46, cdOffset + 46 + nameLen);

    cdOffset += 46 + nameLen + extraLen + commentLen;
    if (name !== targetName) continue;

    if (localHeaderOffset + 30 > buffer.length || buffer.readUInt32LE(localHeaderOffset) !== LFH_SIG) {
      throw new Error(`Invalid ZIP archive: corrupt local header for "${targetName}".`);
    }
    const lfhNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const lfhExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) {
      throw new Error(`Invalid ZIP archive: truncated entry "${targetName}".`);
    }
    const slice = buffer.subarray(dataStart, dataEnd);
    if (method === 0) return slice;
    if (method === 8) return inflateRawSync(slice);
    throw new Error(`Unsupported ZIP compression method ${method} for "${targetName}".`);
  }

  return null;
}

export function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function stripTagsAndNormalize(xmlFragment: string): string {
  const withBreaks = xmlFragment
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<text:tab\b[^>]*\/>/g, '\t')
    .replace(/<text:line-break\b[^>]*\/>/g, '\n');
  const plain = decodeXmlEntities(withBreaks.replace(/<[^>]+>/g, ''));
  return plain
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}

export function extractDocxTextFromBuffer(buffer: Buffer, label = 'document.docx'): string {
  const xmlBuf = findZipEntry(buffer, 'word/document.xml');
  if (!xmlBuf) {
    throw new Error(`DOCX "${label}" does not contain word/document.xml.`);
  }
  const xml = xmlBuf.toString('utf8');
  const lines: string[] = [];
  const paraRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let match: RegExpExecArray | null;
  while ((match = paraRegex.exec(xml)) !== null) {
    const inner = match[1] ?? '';
    const tParts: string[] = [];
    const tokenRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:(tab|br)\b[^>]*\/>/g;
    let tok: RegExpExecArray | null;
    while ((tok = tokenRegex.exec(inner)) !== null) {
      if (tok[2] === 'tab') tParts.push('\t');
      else if (tok[2] === 'br') tParts.push('\n');
      else tParts.push(decodeXmlEntities(tok[1] ?? ''));
    }
    const text = tParts
      .join('')
      .split(/\r?\n/)
      .map((part) => part.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
    if (text.length > 0) lines.push(text);
  }
  const result = lines.join('\n').trim();
  if (result.length === 0) {
    throw new Error(`DOCX "${label}" contains no extractable text.`);
  }
  return result;
}

export function extractOdfTextFromBuffer(buffer: Buffer, label = 'document.odp'): string {
  const xmlBuf = findZipEntry(buffer, 'content.xml');
  if (!xmlBuf) {
    throw new Error(`ODF document "${label}" does not contain content.xml.`);
  }
  const xml = xmlBuf.toString('utf8');
  const lines: string[] = [];
  const blockRegex = /<text:(?:h|p)\b[^>]*>([\s\S]*?)<\/text:(?:h|p)>/g;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(xml)) !== null) {
    const text = stripTagsAndNormalize(match[1] ?? '');
    if (text.length > 0) lines.push(text);
  }
  const result = lines.join('\n').trim();
  if (result.length === 0) {
    throw new Error(`ODF document "${label}" contains no extractable text.`);
  }
  return result;
}
