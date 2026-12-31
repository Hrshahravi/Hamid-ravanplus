import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCaseExportHtml, caseExportFilename } from './caseExport.ts';
import type { CaseRecordView } from '../api/accountClient.ts';

const record: CaseRecordView = {
  id: 'case_1',
  version: 2,
  createdAt: 1_700_000_000_000,
  sourceMessageCount: 1,
  userReported: [
    {
      messageId: 'm1',
      conversationId: 'c1',
      room: 'anxiety-stress',
      text: 'نگران <خواب> هستم',
      createdAt: 1,
    },
  ],
  aiInterpretation: {
    text: 'تفسیر آزمایشی',
    generatedBy: 'petros-auto',
    label: 'ai_interpretation',
  },
  corrections: 'فقط شب‌ها بیدارم',
};

test('the case export is a printable Persian RTL document with escaped visitor text', () => {
  const html = buildCaseExportHtml(record, 'fa');
  assert.match(html, /<html lang="fa" dir="rtl">/);
  assert.match(html, /نسخهٔ 2|نسخهٔ ۲|نسخهٔ 2/);
  assert.ok(html.includes('نگران &lt;خواب&gt; هستم'));
  assert.equal(html.includes('<خواب>'), false);
  assert.ok(html.includes('تفسیر آزمایشی'));
  assert.ok(html.includes('تشخیص پزشکی یا روان‌شناختی نیست'));
  assert.ok(html.includes('فقط شب‌ها بیدارم'));
  assert.ok(html.includes('petros-auto'));
  assert.equal(caseExportFilename(record), 'ravanplus-case-v2.html');
});

test('the case export in English uses LTR and keeps the disclaimer', () => {
  const html = buildCaseExportHtml({ ...record, corrections: null }, 'en');
  assert.match(html, /<html lang="en" dir="ltr">/);
  assert.ok(html.includes('not a medical or psychological diagnosis'));
  assert.ok(html.includes('My correction') === false);
});
