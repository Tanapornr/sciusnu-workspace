import crypto from 'node:crypto';

const SHEET_ID = process.env.GOOGLE_SHEET_ID || '1g_fDWKJO3TQNg3s9isXNGbRxoe_Jpk2nCYusRiIsYu8';
const RANGE = process.env.GOOGLE_SHEET_RANGE || 'Systems!A1:E1000';
const GROUPS = ['scius', 'central', 'university'];

const base64url = value => Buffer.from(value).toString('base64url');

async function accessToken(credentials) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64url(JSON.stringify({
    iss: credentials.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const assertion = `${unsigned}.${signer.sign(credentials.private_key, 'base64url')}`;
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error('Google authentication failed');
  return result.access_token;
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
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    return res.status(503).json({ error: 'ยังไม่ได้ตั้งค่าการเชื่อมต่อ Google Sheets' });
  }
  try {
    const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    if (!credentials.client_email || !credentials.private_key) throw new Error('Incomplete credentials');
    const token = await accessToken(credentials);
    const endpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(SHEET_ID)}/values/${encodeURIComponent(RANGE)}`;
    const response = await fetch(endpoint, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`Google Sheets returned ${response.status}`);
    const sheet = await response.json();
    return res.status(200).json({ systems: parseRows(sheet.values || []) });
  } catch (error) {
    console.error('Systems API:', error.message);
    return res.status(502).json({ error: 'อ่านข้อมูลจาก Google Sheets ไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อและสิทธิ์ของชีต' });
  }
}
