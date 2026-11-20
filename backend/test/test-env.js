process.env.NODE_ENV = 'test';
process.env.PORT = 3001; // Use different port for testing
process.env.REDIS_URL = 'redis://localhost:6379/1'; // Use different Redis database for testing

// Mock other environment variables
process.env.OPENAI_API_KEY = 'test-api-key';
process.env.ELEVENLABS_API_KEY = 'test-api-key';
process.env.ELEVENLABS_VOICE_ID = 'MmafIMKg28Wr0yMh8CEB';
process.env.LIVEKIT_API_KEY = 'test-api-key';
process.env.LIVEKIT_API_SECRET = 'test-secret'; 
// Tests do not reach public culinary APIs. Evidence tests pass their own fetch.
process.env.CUISINE_EXTERNAL_EVIDENCE = '0';
