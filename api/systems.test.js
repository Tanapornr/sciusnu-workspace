import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRows } from './systems.js';

test('reads valid rows and excludes hidden or invalid links', () => {
  const systems = parseRows([
    ['Name', 'URL', 'Group', 'Tag', 'Enabled'],
    ['ระบบจองห้อง', 'https://example.com/book', 'scius', 'จองห้อง', 'TRUE'],
    ['ซ่อน', 'https://example.com/hidden', 'central', '', 'FALSE'],
    ['ลิงก์ไม่ปลอดภัย', 'javascript:alert(1)', 'scius', '', 'TRUE'],
    ['กลุ่มผิด', 'https://example.com/', 'other', '', 'TRUE']
  ]);
  assert.equal(systems.length, 1);
  assert.equal(systems[0].name, 'ระบบจองห้อง');
  assert.equal(systems[0].group, 'scius');
});
