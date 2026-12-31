import assert from 'node:assert/strict';
import test from 'node:test';
import { clinicProblem } from './clinicClient.ts';

test('clinic-side problems are translated for the Persian clinic screen', () => {
  assert.match(
    clinicProblem('The account database is not configured on this deployment.', true),
    /پایگاه دادهٔ حساب/,
  );
  assert.match(clinicProblem('A clinic token is required.', true), /توکن کلینیک/);
  assert.equal(
    clinicProblem('The account database is not configured on this deployment.', false),
    'The account database is not configured on this deployment.',
  );
});
