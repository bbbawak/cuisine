import { readJsonStore, writeJsonStore } from './durable-store.js';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'fs';
import { problem } from './studio.js';

const KEYLEN = 32;

export function createAccounts() {
  return { accounts: [] };
}

export function loadAccounts(file) {
  try {
    const parsed = readJsonStore(file);
    return { accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [] };
  } catch {
    return createAccounts();
  }
}

export function saveAccounts(file, store) {
  if (writeJsonStore(file, { accounts: store.accounts || [] })) return;
  const temporary = `${file}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(temporary, JSON.stringify({ accounts: store.accounts || [] }), { mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

function usernameOf(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, KEYLEN).toString('hex');
  return `${salt}:${hash}`;
}

function passwordMatches(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const next = scryptSync(password, salt, KEYLEN);
  const prev = Buffer.from(hash, 'hex');
  if (next.length !== prev.length) return false;
  return timingSafeEqual(next, prev);
}

function publicAccount(account) {
  return { id: account.id, name: account.name, username: account.username };
}

export function registerAccount(store, input) {
  const name = String(input.name || '').trim().slice(0, 40);
  const username = usernameOf(input.username);
  const password = String(input.password || '');
  if (!name) throw problem(400, 'Add a display name. Not your legal name.');
  if (username.length < 3) throw problem(400, 'Choose a username with at least 3 letters or numbers.');
  if (password.length < 8 || password.length > 72) throw problem(400, 'Use a password of 8 to 72 characters.');
  store.accounts = store.accounts || [];
  if (store.accounts.some((item) => item.username === username)) throw problem(400, 'That username is already used.');
  const account = {
    id: `acct-${randomBytes(6).toString('hex')}`,
    name,
    username,
    password: hashPassword(password),
  };
  store.accounts.push(account);
  return publicAccount(account);
}

export function loginAccount(store, input) {
  const username = usernameOf(input.username);
  const password = String(input.password || '');
  const account = (store.accounts || []).find((item) => item.username === username);
  if (!account || !passwordMatches(password, account.password)) {
    throw problem(401, 'That username or password does not match.');
  }
  return publicAccount(account);
}
