import test from 'node:test';
import assert from 'node:assert/strict';
import { isOwnerGitHubLogin } from './admin-security.ts';

test('only the configured owner GitHub account can access admin', () => {
  assert.equal(isOwnerGitHubLogin('jaatlakshya496-jpg'), true);
  assert.equal(isOwnerGitHubLogin('JAATLAKSHYA496-JPG'), true);
  assert.equal(isOwnerGitHubLogin('another-user'), false);
  assert.equal(isOwnerGitHubLogin(undefined), false);
});
