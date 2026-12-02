import { DomainError } from './domain.mjs';
import { departments } from './curriculum.mjs';
export function loginEmail(value){
  if(typeof value!=='string'||value.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(value.trim()))throw new DomainError('Enter a valid email address.');
  return value.trim().toLowerCase();
}
export function validatePassword(password,confirmation){
  if(typeof password!=='string'||password.length<12||password.length>128)throw new DomainError('Use a password between 12 and 128 characters.');
  if(password!==confirmation)throw new DomainError('The passwords do not match.');
}
export function registrationInput(input){
  const email=loginEmail(input.email);validatePassword(input.password,input.confirmPassword);
  if(typeof input.name!=='string'||input.name.trim().length<2||input.name.trim().length>80)throw new DomainError('Enter your full name (2–80 characters).');
  if(!departments.includes(input.department))throw new DomainError('Choose your department.');
  return {email,name:input.name.trim(),department:input.department,password:input.password};
}
