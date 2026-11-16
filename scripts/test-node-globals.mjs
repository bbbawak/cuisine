// Run legacy Mocha-style tests under node:test when Mocha is unavailable.
// Only for tests that use basic describe/it hooks; does not change application code.
import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
Object.assign(globalThis, { describe, it, before, after, beforeEach, afterEach });
