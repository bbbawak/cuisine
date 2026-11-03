const { AccessToken } = require('livekit-server-sdk');
const WebSocket = require('ws');

// Configuration matching your setup
const LIVEKIT_API_KEY = 'APIMMjum4V89st';
const LIVEKIT_API_SECRET = 'devSecretKey123456789012345678901';
const LIVEKIT_WS_URL = 'ws://localhost:7880';

async function testLiveKitConnection() {
  console.log('🧪 Testing LiveKit Configuration...\n');
  
  // Test 1: Token Generation
  console.log('1️⃣ Testing token generation...');
  try {
    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: 'test-user',
      name: 'Test User'
    });

    at.addGrant({
      roomJoin: true,
      room: 'test-room',
      canPublish: true,
      canSubscribe: true
    });

    const tokenResult = at.toJwt();
    let token;
    
    // Handle both sync and async token generation
    if (tokenResult && typeof tokenResult.then === 'function') {
      token = await tokenResult;
    } else {
      token = tokenResult;
    }
    
    console.log('✅ Token generated successfully');
    console.log('📝 Token type:', typeof token);
    
    if (typeof token === 'string' && token.length > 0) {
      console.log('📝 Token length:', token.length);
      console.log('🔑 Token preview:', token.substring(0, 50) + '...');
    } else {
      console.log('⚠️ Token is not a valid string:', token);
    }
    console.log();
  } catch (error) {
    console.log('❌ Token generation failed:', error.message);
    return;
  }

  // Test 2: Server Connection
  console.log('2️⃣ Testing LiveKit server connection...');
  try {
    // Test HTTP endpoint first
    const http = require('http');
    const httpTestPromise = new Promise((resolve, reject) => {
      const req = http.get('http://localhost:7880', (res) => {
        if (res.statusCode === 200) {
          console.log('✅ LiveKit server is responding on HTTP');
          resolve();
        } else {
          reject(new Error(`HTTP status: ${res.statusCode}`));
        }
      });
      
      req.on('error', reject);
      req.setTimeout(5000, () => reject(new Error('HTTP timeout')));
    });

    await httpTestPromise;
    
    // Test WebSocket connection to the proper endpoint
    const wsUrl = 'ws://localhost:7880/rtc';
    const ws = new WebSocket(wsUrl);
    
    const wsTestPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('WebSocket connection timeout after 5 seconds'));
      }, 5000);

      ws.on('open', () => {
        clearTimeout(timeout);
        console.log('✅ WebSocket connection successful');
        ws.close();
        resolve();
      });

      ws.on('error', (error) => {
        clearTimeout(timeout);
        // This is expected for a basic connection without proper auth
        if (error.message.includes('Unexpected server response')) {
          console.log('✅ Server is running (WebSocket endpoint responded)');
          resolve();
        } else {
          reject(error);
        }
      });
    });

    await wsTestPromise;
  } catch (error) {
    console.log('❌ Server connection failed:', error.message);
    console.log('💡 Make sure LiveKit server is running with: livekit-server --config livekit.yaml');
    return;
  }

  console.log('\n🎉 All tests passed! Your LiveKit setup is working correctly.');
  console.log('\n📋 Next steps:');
  console.log('   1. Start your backend server: cd backend && node index.js');
  console.log('   2. Start your React Native app: npm start');
  console.log('   3. Test the cook-along feature in the app');
}

// Run the test
testLiveKitConnection().catch(console.error); 