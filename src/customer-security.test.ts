import assert from 'node:assert/strict';
import test from 'node:test';
import { isVerifiedApplicationOwner } from './customer-security.ts';

test('verified customer can access an application registered to the same email', () => {
  assert.equal(
    isVerifiedApplicationOwner(
      { id: 'firebase-user-1', email: 'Owner@Example.com', fullName: 'Owner', emailVerified: true },
      { email: 'owner@example.com' }
    ),
    true
  );
});

test('unverified customer cannot claim an application by supplying its email', () => {
  assert.equal(
    isVerifiedApplicationOwner(
      { id: 'firebase-user-2', email: 'owner@example.com', fullName: 'Attacker', emailVerified: false },
      { email: 'owner@example.com' }
    ),
    false
  );
});

test('verified customer cannot access an application registered to another email', () => {
  assert.equal(
    isVerifiedApplicationOwner(
      { id: 'firebase-user-2', email: 'attacker@example.com', fullName: 'Attacker', emailVerified: true },
      { email: 'owner@example.com' }
    ),
    false
  );
});
