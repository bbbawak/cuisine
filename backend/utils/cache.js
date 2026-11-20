/**
 * Redis cache utility for optimizing API performance.
 * Falls back to an in-memory Map when Redis is unavailable.
 */
import { createClient } from 'redis';

// Cache TTL constants
const RECIPE_TTL = 60 * 60 * 24; // 24 hours
const AUTOCOMPLETE_TTL = 60 * 60; // 1 hour

let client;
let useRedis = false;
const memory = new Map();

const initCache = async () => {
  try {
    client = createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379',
    });

    client.on('error', (error) => {
      console.error('Redis client error:', error.message);
    });

    await client.connect();
    useRedis = true;
    console.log('Redis connected successfully');
    return true;
  } catch (error) {
    console.log('Redis connection failed, using in-memory cache:', error.message);
    client = null;
    useRedis = false;
    return false;
  }
};

const get = async (key) => {
  try {
    if (useRedis && client) {
      const value = await client.get(key);
      return value ? JSON.parse(value) : null;
    }
    const value = memory.get(key);
    if (value && value.expiry > Date.now()) {
      return value.data;
    }
    memory.delete(key);
    return null;
  } catch (error) {
    console.error('Cache get error:', error);
    return null;
  }
};

const set = async (key, value, ttl = RECIPE_TTL) => {
  try {
    if (useRedis && client) {
      await client.setEx(key, ttl, JSON.stringify(value));
      return true;
    }
    memory.set(key, {
      data: value,
      expiry: Date.now() + (ttl * 1000),
    });
    return true;
  } catch (error) {
    console.error('Cache set error:', error);
    return false;
  }
};

/**
 * Delete value from cache
 * @param {string} key - Cache key
 * @returns {Promise<boolean>} - Success status
 */
async function del(key) {
  try {
    if (useRedis && client) {
      await client.del(key);
      return true;
    }
    memory.delete(key);
    return true;
  } catch (error) {
    console.error(`Cache delete error for key "${key}":`, error);
    return false;
  }
}

/**
 * Flush all cache
 * @returns {Promise<boolean>} - Success status
 */
async function flush() {
  try {
    if (useRedis && client) {
      await client.flushAll();
      return true;
    }
    memory.clear();
    return true;
  } catch (error) {
    console.error('Cache flush error:', error);
    return false;
  }
}

/**
 * Generate a cache key
 * @param {string} prefix - Key prefix
 * @param {Object} params - Parameters to include in key
 * @returns {string} - Cache key
 */
function generateKey(prefix, params = {}) {
  const parts = [prefix];

  Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([key, value]) => {
      parts.push(`${key}:${value}`);
    });

  return parts.join(':');
}

// Export all functions
export {
  initCache,
  get,
  set,
  del,
  flush,
  generateKey,
  AUTOCOMPLETE_TTL,
  RECIPE_TTL,
};
