import assert from 'node:assert/strict';
import test from 'node:test';
import {
  caseFromRow,
  caseSummaryMessages,
  mentionsCrisisSignal,
  nextVersion,
  requiresGuardianConsent,
  selectUserStatements,
  validCorrection,
} from './caseRecord.ts';

const rows = [
  { id: 'm1', conversation_id: 'c1', room: 'anxiety-stress', sender: 'user', text: 'این هفته خوابم کم شده', created_at: 10 },
  { id: 'm2', conversation_id: 'c1', room: 'anxiety-stress', sender: 'companion', text: 'می‌شنوم که...', created_at: 11 },
  { id: 'm3', conversation_id: 'c2', room: 'trauma-grief', sender: 'user', text: 'دلم برایش تنگ شده', created_at: 12 },
];

test('only the visitor’s own words are quoted, each with the message it came from', () => {
  const statements = selectUserStatements(rows);
  assert.deepEqual(
    statements.map((statement) => statement.messageId),
    ['m1', 'm3'],
  );
  assert.equal(statements[0].conversationId, 'c1');
  assert.equal(statements[1].room, 'trauma-grief');
  assert.equal(statements[0].text, 'این هفته خوابم کم شده');
  assert.deepEqual(selectUserStatements(rows, 1).map((s) => s.messageId), ['m3']);
  assert.deepEqual(selectUserStatements([]), []);
});

test('a new summary always gets a version above every earlier one', () => {
  assert.equal(nextVersion([]), 1);
  assert.equal(nextVersion([1, 2, 3]), 4);
  assert.equal(nextVersion([5, 2]), 6);
});

test('the model is told only to summarise the quoted words, without diagnosing', () => {
  const messages = caseSummaryMessages(selectUserStatements(rows));
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /Do not diagnose/);
  assert.match(messages[0].content, /AI interpretation/);
  assert.ok(messages[1].content.includes('این هفته خوابم کم شده'));
  assert.equal(messages[1].content.includes('می‌شنوم که...'), false);

  // Contact details the visitor typed are redacted before the model sees them.
  const withPii = caseSummaryMessages([
    {
      messageId: 'm1',
      conversationId: 'c1',
      room: null,
      text: 'شماره من ۰۹۱۲۱۲۳۴۵۶۷ است و ایمیل sara@example.com',
      createdAt: 1,
    },
  ]);
  assert.equal(withPii.length, 2);
  assert.equal(withPii[1].content.includes('۰۹۱۲۱۲۳۴۵۶۷'), false);
  assert.equal(withPii[1].content.includes('sara@example.com'), false);
  assert.match(withPii[1].content, /حذف شد/);
});

test('a risk to life in the visitor’s own words is flagged on the record', () => {
  assert.equal(mentionsCrisisSignal(selectUserStatements(rows)), false);
  const withCrisis = [
    ...rows,
    { id: 'm4', conversation_id: 'c2', room: 'trauma-grief', sender: 'user', text: 'می‌خواهم خودم را بکشم', created_at: 13 },
  ];
  assert.equal(mentionsCrisisSignal(selectUserStatements(withCrisis)), true);
});

test('a child or adolescent record needs the guardian’s consent to be shared', () => {
  assert.equal(requiresGuardianConsent(selectUserStatements(rows)), false);
  const child = [
    ...rows,
    {
      id: 'm5',
      conversation_id: 'c3',
      room: 'child-adolescent',
      sender: 'user',
      text: 'پسرم شب‌ها نمی‌خوابد',
      created_at: 14,
    },
  ];
  assert.equal(requiresGuardianConsent(selectUserStatements(child)), true);
  assert.equal(requiresGuardianConsent([]), false);
});

test('a correction is optional text and never longer than 1000 characters', () => {
  assert.deepEqual(validCorrection(''), { ok: true, value: null });
  assert.deepEqual(validCorrection('  این را اشتباه نوشتم  '), { ok: true, value: 'این را اشتباه نوشتم' });
  assert.equal(validCorrection(42).ok, false);
  assert.equal(validCorrection('x'.repeat(1001)).ok, false);
});

test('a stored summary keeps user statements and the AI interpretation apart', () => {
  const record = caseFromRow({
    id: 'case-1',
    version: 2,
    created_at: 20,
    source_message_count: 2,
    user_reported: JSON.stringify(selectUserStatements(rows)),
    ai_interpretation: JSON.stringify({ text: 'تفسیر هوش مصنوعی', generatedBy: 'petros-auto' }),
    corrections: 'خودم اصلاح کردم',
    generated_by: 'petros-auto',
  });
  assert.equal(record.id, 'case-1');
  assert.equal(record.version, 2);
  assert.equal(record.userReported.length, 2);
  assert.equal(record.aiInterpretation.label, 'ai_interpretation');
  assert.equal(record.aiInterpretation.text, 'تفسیر هوش مصنوعی');
  assert.equal(record.corrections, 'خودم اصلاح کردم');
  // A broken row never crashes the screen.
  const broken = caseFromRow({
    ...{
      id: 'case-2',
      version: 1,
      created_at: 1,
      source_message_count: 0,
      user_reported: 'not json',
      ai_interpretation: '{',
      corrections: null,
      generated_by: 'm',
    },
  });
  assert.deepEqual(broken.userReported, []);
  assert.equal(broken.aiInterpretation.text, '');
});
