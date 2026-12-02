import test from 'node:test';
import assert from 'node:assert/strict';
import { registrationInput,validatePassword } from '../lib/password-auth.mjs';
test('registration accepts a login email and department without client-supplied privilege fields',()=>{
  const result=registrationInput({name:' Test Employee ',email:' PERSON@EXAMPLE.COM ',department:'Sales',password:'a long test passphrase',confirmPassword:'a long test passphrase',role:'admin',active:true});
  assert.equal(result.email,'person@example.com');assert.equal(result.name,'Test Employee');assert.equal(result.role,undefined);assert.equal(result.active,undefined);
});
test('registration rejects invalid departments and mismatched or short passwords',()=>{
  assert.throws(()=>validatePassword('short','short'));assert.throws(()=>validatePassword('a long passphrase','different value'));
  assert.throws(()=>registrationInput({name:'Employee',email:'a@example.com',department:'Admin',password:'a long passphrase',confirmPassword:'a long passphrase'}));
});
