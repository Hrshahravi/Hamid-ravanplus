import { isCrisis, redactForModel } from './companion.ts';

/*
 * The psychological case record.
 *
 * A summary is always two things kept apart: what the visitor wrote, quoted
 * verbatim with the message it came from, and an AI interpretation, labelled
 * as an interpretation. It is never a diagnosis, never a prescription, and an
 * empty space is never filled with an invented fact. A new summary is a new
 * version; an earlier one is kept as it was.
 */

export interface StoredMessageRow {
  id: string;
  conversation_id: string;
  room: string | null;
  sender: string;
  text: string;
  created_at: number;
}

export interface UserStatement {
  messageId: string;
  conversationId: string;
  room: string | null;
  text: string;
  createdAt: number;
}

export interface CaseRecord {
  id: string;
  version: number;
  createdAt: number;
  sourceMessageCount: number;
  userReported: UserStatement[];
  aiInterpretation: { text: string; generatedBy: string; label: 'ai_interpretation' };
  corrections: string | null;
}

/** The visitor's own statements, verbatim, newest kept within the limit. */
export function selectUserStatements(rows: StoredMessageRow[], limit = 40): UserStatement[] {
  return rows
    .filter((row) => row.sender === 'user' && row.text.trim().length > 0)
    .slice(-limit)
    .map((row) => ({
      messageId: row.id,
      conversationId: row.conversation_id,
      room: row.room,
      text: row.text,
      createdAt: row.created_at,
    }));
}

/** A new summary never takes an earlier version's number. */
export function nextVersion(versions: number[]): number {
  return versions.reduce((highest, version) => Math.max(highest, version), 0) + 1;
}

/** The instruction to the model: summarise only what the visitor wrote. */
export function caseSummaryMessages(
  statements: UserStatement[],
): { role: 'system' | 'user'; content: string }[] {
  const quoted = statements
    .map((statement, index) => `${index + 1}. ${redactForModel(statement.text).text || '[متن حذف شد]'}`)
    .join('\n');
  return [
    {
      role: 'system',
      content:
        'You summarise, in Persian, only the visitor’s own words given to you below. ' +
        'Write at most 220 words, in short labelled sections: main concerns; what the ' +
        'visitor reports as difficulties or symptoms, in their words; relevant background, ' +
        'if mentioned; interventions or exercises discussed, if mentioned; progress or ' +
        'change, if mentioned; unresolved concerns and recommended human follow-up. Keep ' +
        'what the visitor wrote apart from your own interpretation and label it clearly. ' +
        'Do not diagnose, do not name an illness, do not prescribe, and do not add any ' +
        'fact that is not in the quoted words. This text is an AI interpretation, not a clinical record.',
    },
    {
      role: 'user',
      content: `The visitor wrote these words:\n${quoted}`,
    },
  ];
}

/** A risk to life is noted on the record from the visitor's own words. */
export function mentionsCrisisSignal(statements: UserStatement[]): boolean {
  return statements.some((statement) => isCrisis(statement.text));
}

/**
 * A child or adolescent room's record is shared only with the guardian's
 * consent, recorded beside the visitor's own consent.
 */
export function requiresGuardianConsent(statements: UserStatement[]): boolean {
  return statements.some((statement) => statement.room === 'child-adolescent');
}

/** The owner's correction: plain text, or an empty string to clear it. */
export function validCorrection(value: unknown): { ok: boolean; value: string | null; problem?: string } {
  if (value === null || value === '') return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false, value: null, problem: 'correction must be text' };
  const trimmed = value.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > 1000) return { ok: false, value: null, problem: 'correction is longer than 1000 characters' };
  return { ok: true, value: trimmed };
}

/** The stored summary, shaped for the visitor's own screen. */
export function caseFromRow(row: {
  id: string;
  version: number;
  created_at: number;
  source_message_count: number;
  user_reported: string;
  ai_interpretation: string;
  corrections: string | null;
  generated_by: string;
}): CaseRecord {
  let userReported: UserStatement[] = [];
  let aiText = '';
  try {
    const parsed = JSON.parse(row.user_reported) as unknown;
    if (Array.isArray(parsed)) userReported = parsed as UserStatement[];
  } catch {
    userReported = [];
  }
  try {
    const parsed = JSON.parse(row.ai_interpretation) as { text?: unknown };
    aiText = typeof parsed.text === 'string' ? parsed.text : '';
  } catch {
    aiText = '';
  }
  return {
    id: row.id,
    version: row.version,
    createdAt: row.created_at,
    sourceMessageCount: row.source_message_count,
    userReported,
    aiInterpretation: { text: aiText, generatedBy: row.generated_by, label: 'ai_interpretation' },
    corrections: row.corrections,
  };
}
