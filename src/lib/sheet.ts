/** A spreadsheet file (.xlsx), written here so the shop's lists never pass through anybody else's service. */
export interface Page { name: string; head: string[]; rows: (string | number)[][]; rtl?: boolean }

const bytes = (s: string) => new TextEncoder().encode(s)
const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n >>> 0 })
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0 }

/** Files side by side in one, not squeezed. That is all a workbook needs. */
function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [], list: Uint8Array[] = []
  let at = 0
  const head = (sign: number, fields: [number, number][]) => { const b = new Uint8Array(4 + fields.reduce((n, [size]) => n + size, 0)), v = new DataView(b.buffer); v.setUint32(0, sign, true); let k = 4; for (const [size, value] of fields) { if (size === 2) v.setUint16(k, value, true); else v.setUint32(k, value, true); k += size } return b }
  for (const [name, text] of files) {
    const n = bytes(name), data = bytes(text)
    // Names are UTF-8, stored as they are, dated 1 January 1980.
    const same: [number, number][] = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, crc(data)], [4, data.length], [4, data.length], [2, n.length], [2, 0]]
    parts.push(head(0x04034b50, same), n, data)
    list.push(head(0x02014b50, [[2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n)
    at += 30 + n.length + data.length
  }
  const size = list.reduce((n, b) => n + b.length, 0), all = [...parts, ...list, head(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])]
  const out = new Uint8Array(all.reduce((n, b) => n + b.length, 0)); let k = 0
  for (const b of all) { out.set(b, k); k += b.length }
  return out
}

/** Signs that are not allowed in such a file are left out, or the whole file would not open. */
const safe = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const column = (n: number): string => (n > 25 ? column(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26)
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', MAIN = `xmlns="${NS}spreadsheetml/2006/main"`, REL = `${NS}officeDocument/2006/relationships`, PACK = `${NS}package/2006/`
// Text is marked as text, so a name that starts with "=" is a name and a phone number keeps its first nought.
const cell = (v: string | number, at: string, bold = false) => { const s = bold ? ' s="1"' : ''; return typeof v === 'number' && Number.isFinite(v) ? `<c r="${at}"${s}><v>${v}</v></c>` : v === '' ? '' : `<c r="${at}"${s} t="inlineStr"><is><t xml:space="preserve">${safe(String(v))}</t></is></c>` }
function sheet({ head, rows, rtl }: Page) {
  const wide = head.map((h, k) => Math.min(48, Math.max(8, h.length, ...rows.slice(0, 400).map(r => String(r[k] ?? '').length)) + 2))
  const row = (r: (string | number)[], n: number, bold?: boolean) => `<row r="${n}">${r.map((v, k) => cell(v, column(k) + n, bold)).join('')}</row>`
  return `${X}<worksheet ${MAIN}><sheetViews><sheetView${rtl ? ' rightToLeft="1"' : ''} workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${wide.length ? `<cols>${wide.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${row(head, 1, true)}${rows.map((r, k) => row(r, k + 2)).join('')}</sheetData></worksheet>`
}
export function workbook(pages: Page[]) {
  const names = pages.map((p, k) => safe(p.name.replace(/[\\/:?*[\]]/g, ' ').trim().slice(0, 31).trim() || String(k + 1)))
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${PACK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${pages.map((_, k) => `<Override PartName="/xl/worksheets/sheet${k + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${PACK}relationships"><Relationship Id="r1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook ${MAIN} xmlns:r="${REL}"><sheets>${names.map((n, k) => `<sheet name="${n}" sheetId="${k + 1}" r:id="s${k + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${PACK}relationships">${pages.map((_, k) => `<Relationship Id="s${k + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${k + 1}.xml"/>`).join('')}<Relationship Id="st" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet ${MAIN}><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf fontId="1" applyFont="1" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...pages.map((p, k): [string, string] => [`xl/worksheets/sheet${k + 1}.xml`, sheet(p)]),
  ])
}
