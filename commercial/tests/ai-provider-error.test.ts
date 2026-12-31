import {test} from 'node:test';
import assert from 'node:assert/strict';
import {providerFailure} from '../../src/lib/ai-provider-error';
test('AI failures expose useful status and quota guidance without arbitrary provider content',()=>{
 assert.match(providerFailure(401,'invalid_api_key').message,/authentication/);
 assert.match(providerFailure(429,'insufficient_quota').message,/billing/);
 assert.match(providerFailure(429,'rate_limit_exceeded').message,/rate limit/);
 assert.match(providerFailure(403,null).message,/permissions/);
 assert.match(providerFailure(404,null).message,/model/);
 assert.doesNotMatch(providerFailure(400,'untrusted-secret-content').message,/untrusted-secret-content/);
});
