const SHEET_ID = process.env.GOOGLE_SHEET_ID || '1g_fDWKJO3TQNg3s9isXNGbRxoe_Jpk2nCYusRiIsYu8';
const SHEET_GID = process.env.GOOGLE_SHEET_GID || '5843546';
const GROUPS = ['scius', 'central', 'university'];

export function parseCsv(csv) {
  const rows = [];
  let row = [], value = '', quoted = false;
  const input = csv.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(value); value = ''; }
    else if (char === '\n') { row.push(value); rows.push(row); row = []; value = ''; }
    else if (char !== '\r') value += char;
  }
  if (quoted) throw new Error('Invalid CSV');
  if (value || row.length) { row.push(value); rows.push(row); }
  return rows;
}

export function parseRows(values) {
  const [header = [], ...data] = values;
  const normalized = header.map(value => String(value).trim().toLowerCase());
  const column = (...names) => names.map(name => normalized.indexOf(name)).find(index => index >= 0) ?? -1;
  const nameIndex = column('name', 'ชื่อระบบ');
  const urlIndex = column('url', 'ลิงก์', 'ลิงก์ระบบ');
  const groupIndex = column('group', 'กลุ่ม');
  const tagIndex = column('tag', 'หมวดงาน');
  const enabledIndex = column('enabled', 'แสดงผล');
  if (nameIndex < 0 || urlIndex < 0 || groupIndex < 0) throw new Error('Missing Name, URL, or Group column');
  return data.flatMap((row, index) => {
    const name = String(row[nameIndex] ?? '').trim();
    const rawUrl = String(row[urlIndex] ?? '').trim();
    const group = String(row[groupIndex] ?? '').trim().toLowerCase();
    const tag = String(row[tagIndex] ?? '').trim();
    const enabled = String(row[enabledIndex] ?? 'TRUE').trim().toLowerCase();
    if (!name || !rawUrl || enabled === 'false' || enabled === 'no' || enabled === '0') return [];
    if (!GROUPS.includes(group)) return [];
    let url;
    try { url = new URL(rawUrl); } catch { return []; }
    if (!['https:', 'http:'].includes(url.protocol)) return [];
    return [{ id: index + 2, name, url: url.href, group, tag: tag || 'ทั่วไป' }];
  });
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  try {
    const endpoint = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(SHEET_ID)}/export?format=csv&gid=${encodeURIComponent(SHEET_GID)}`;
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error(`Google Sheets returned ${response.status}`);
    const csv = await response.text();
    return res.status(200).json({ systems: parseRows(parseCsv(csv)) });
  } catch (error) {
    console.error('Systems API:', error.message);
    return res.status(502).json({ error: 'อ่านข้อมูลจาก Google Sheets ไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อและสิทธิ์ของชีต' });
  }
}
