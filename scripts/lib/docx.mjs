// Minimal .docx → Markdown text extraction (headings, list items, paragraphs, tables as rows).
// Reads the zip directly with node:zlib; no dependencies. Not a full Word renderer.

import zlib from 'node:zlib';

function unzipEntry(buf, wanted) {
  // find End Of Central Directory record
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a valid .docx (zip) file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    if (name === wanted) {
      const lName = buf.readUInt16LE(local + 26), lExtra = buf.readUInt16LE(local + 28);
      const start = local + 30 + lName + lExtra;
      const data = buf.subarray(start, start + csize);
      if (method === 0) return data;
      if (method === 8) return zlib.inflateRawSync(data, { maxOutputLength: 50 * 1024 * 1024 });
      throw new Error(`Unsupported zip compression method ${method}`);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`${wanted} not found — is this a Word .docx file?`);
}

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export function docxToMarkdown(buf) {
  const xml = unzipEntry(buf, 'word/document.xml').toString('utf8');
  const body = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (tbl) => {
    const rows = tbl.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || [];
    const md = rows.map((r) => '| ' + (r.match(/<w:tc[ >][\s\S]*?<\/w:tc>/g) || []).map((c) => text(c).replace(/\|/g, '\\|')).join(' | ') + ' |');
    if (md.length) md.splice(1, 0, '|' + ' --- |'.repeat((rows[0].match(/<w:tc[ >]/g) || []).length));
    return `<w:p><w:r><w:t>\u0000TABLE${Buffer.from(md.join('\n')).toString('base64')}</w:t></w:r></w:p>`;
  });
  const out = [];
  for (const p of body.match(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g) || []) {
    const t = text(p);
    if (t.startsWith('\u0000TABLE')) { out.push(Buffer.from(t.slice(6), 'base64').toString('utf8'), ''); continue; }
    if (!t.trim()) { out.push(''); continue; }
    const style = (p.match(/<w:pStyle w:val="([^"]+)"/) || [])[1] || '';
    const hl = (style.match(/^(?:Heading|heading)\s?(\d)/) || [])[1] || (/^Title$/i.test(style) ? '1' : '');
    if (hl) out.push('#'.repeat(Math.min(6, Number(hl))) + ' ' + t.trim());
    else if (/<w:numPr[\s>/]/.test(p) || /List/i.test(style)) out.push('- ' + t.trim());
    else out.push(t.trim());
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function text(x) {
  return decode((x.replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n').match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>/g) || [])
    .map((t) => t.replace(/<[^>]+>/g, '')).join(''));
}
