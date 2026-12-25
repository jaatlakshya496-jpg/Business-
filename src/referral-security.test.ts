import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldCreditReferralReward } from './referral-security.ts';

const referrer = { id: 'referrer-1' };

test('referral rewards are only eligible after approval', () => {
  assert.equal(
    shouldCreditReferralReward(
      { id: 'app-1', status: 'Submitted', referredByApplicationId: referrer.id },
      referrer,
      []
    ),
    false
  );
});

test('approved referral can be credited once', () => {
  assert.equal(
    shouldCreditReferralReward(
      { id: 'app-1', status: 'Approved', email: 'friend@example.com', referredByApplicationId: referrer.id },
      referrer,
      []
    ),
    true
  );
});

test('same applicant cannot earn repeated referral rewards from another referrer', () => {
  assert.equal(
    shouldCreditReferralReward(
      { id: 'app-2', status: 'Approved', email: 'FRIEND@example.com', referredByApplicationId: 'referrer-2' },
      referrer,
      [{
        id: 'app-1',
        status: 'Approved',
        email: 'friend@example.com',
        referredByApplicationId: 'referrer-1',
        referralRewardCreditedAt: '2026-12-25T00:00:00.000Z',
      }]
    ),
    false
  );
});

test('a previously credited application cannot be credited twice', () => {
  assert.equal(
    shouldCreditReferralReward(
      {
        id: 'app-1',
        status: 'Approved',
        referredByApplicationId: referrer.id,
        referralRewardCreditedAt: '2026-12-25T00:00:00.000Z',
      },
      referrer,
      []
    ),
    false
  );
});
