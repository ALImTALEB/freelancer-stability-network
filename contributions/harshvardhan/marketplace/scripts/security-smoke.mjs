// Repeatable checks against the local app; this complements the ZAP CI baseline.
import assert from 'node:assert/strict';
const base=process.env.TEST_URL||'http://localhost:3100';
const page=await fetch(base);
assert.equal(page.status,200);
assert.match(page.headers.get('content-security-policy')||'',/frame-ancestors 'none'/);
assert.match(page.headers.get('content-security-policy')||'',/script-src .*nonce-/);
assert.equal(page.headers.get('x-content-type-options'),'nosniff');
assert.equal(page.headers.get('x-frame-options'),'DENY');
const denied=await fetch(base+'/api/messages',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://untrusted.example'},body:'{}'});
assert.equal(denied.status,403);
const unauth=await fetch(base+'/api/conversations');assert.equal(unauth.status,401);
const callback=await fetch(base+'/api/payments/webhook',{method:'POST',headers:{'Content-Type':'application/json','stripe-signature':'invalid'},body:'{}'});assert.ok([400,503].includes(callback.status));
console.log('Security smoke checks passed: CSP, framing, MIME, origin, private messages, webhook.');
