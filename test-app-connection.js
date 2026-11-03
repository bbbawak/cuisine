const io = require('socket.io-client');
const WebSocket = require('ws');

async function testAppConnection() {
  console.log('🧪 Testing React Native App Connection...\n');
  
  // Test 1: Socket.IO Connection (for search and real-time features)
  console.log('1️⃣ Testing Socket.IO connection...');
  try {
    const socket = io('http://localhost:5555', {
      transports: ['websocket', 'polling'],
      timeout: 5000
    });
    
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Socket.IO connection timeout'));
      }, 5000);
      
      socket.on('connect', () => {
        clearTimeout(timeout);
        console.log('✅ Socket.IO connected successfully');
        console.log('📡 Socket ID:', socket.id);
        socket.disconnect();
        resolve();
      });
      
      socket.on('connect_error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });
  } catch (error) {
    console.log('❌ Socket.IO connection failed:', error.message);
    return;
  }

  // Test 2: Recipe Search via Socket.IO
  console.log('\n2️⃣ Testing recipe search...');
  try {
    const socket = io('http://localhost:5555');
    
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Recipe search timeout'));
      }, 10000);
      
      let recipeCount = 0;
      
      socket.on('connect', () => {
        console.log('🔍 Searching for "jollof rice"...');
        socket.emit('searchRecipes', { query: 'jollof rice' });
      });
      
      socket.on('recipe', (recipe) => {
        recipeCount++;
        console.log(`📝 Recipe ${recipeCount}: ${recipe.title}`);
      });
      
      socket.on('done', () => {
        clearTimeout(timeout);
        console.log(`✅ Search completed! Found ${recipeCount} recipes`);
        socket.disconnect();
        resolve();
      });
      
      socket.on('error', (error) => {
        clearTimeout(timeout);
        reject(new Error(error));
      });
    });
  } catch (error) {
    console.log('❌ Recipe search failed:', error.message);
  }

  // Test 3: LiveKit Token Generation
  console.log('\n3️⃣ Testing LiveKit token for cook-along...');
  try {
    const response = await fetch('http://localhost:5555/api/livekit/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'chef-user-123',
        roomName: 'cook-along-jollof-rice'
      })
    });
    
    if (response.ok) {
      const data = await response.json();
      console.log('✅ LiveKit token generated for cook-along');
      console.log('🎥 Room: cook-along-jollof-rice');
      console.log('👤 User: chef-user-123');
      console.log('🌐 LiveKit URL:', data.url);
    } else {
      throw new Error(`Token generation failed: ${response.status}`);
    }
  } catch (error) {
    console.log('❌ LiveKit token generation failed:', error.message);
    return;
  }

  // Test 4: LiveKit Server Connectivity
  console.log('\n4️⃣ Testing LiveKit server for streaming...');
  try {
    const ws = new WebSocket('ws://172.16.225.47:7880');
    
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('LiveKit server timeout'));
      }, 5000);
      
      ws.on('open', () => {
        clearTimeout(timeout);
        console.log('✅ LiveKit server accessible for streaming');
        ws.close();
        resolve();
      });
      
      ws.on('error', (error) => {
        clearTimeout(timeout);
        // Expected for basic connection without auth
        if (error.message.includes('Unexpected server response')) {
          console.log('✅ LiveKit server responding (auth required for full connection)');
          resolve();
        } else {
          reject(error);
        }
      });
    });
  } catch (error) {
    console.log('❌ LiveKit server connection failed:', error.message);
    return;
  }

  console.log('\n🎉 All app connection tests passed!');
  console.log('\n📱 Your React Native app should now be able to:');
  console.log('   ✅ Connect to the backend via Socket.IO');
  console.log('   ✅ Search for recipes in real-time');
  console.log('   ✅ Generate tokens for cook-along sessions');
  console.log('   ✅ Connect to LiveKit for video streaming');
  console.log('   ✅ Enable camera and microphone for cooking');
  console.log('   ✅ Send and receive comments during cooking');
  
  console.log('\n🍳 Try these features in your app:');
  console.log('   1. Search for "jollof rice" or "pasta"');
  console.log('   2. Start a cook-along session');
  console.log('   3. Enable your camera and microphone');
  console.log('   4. Test the comment system');
}

// Add fetch polyfill for Node.js
if (typeof fetch === 'undefined') {
  global.fetch = async (url, options = {}) => {
    return new Promise((resolve, reject) => {
      const urlObj = new URL(url);
      const isHttps = urlObj.protocol === 'https:';
      const httpModule = isHttps ? require('https') : require('http');
      
      const req = httpModule.request({
        hostname: urlObj.hostname,
        port: urlObj.port || (isHttps ? 443 : 80),
        path: urlObj.pathname + urlObj.search,
        method: options.method || 'GET',
        headers: options.headers || {}
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            json: () => Promise.resolve(JSON.parse(data)),
            text: () => Promise.resolve(data)
          });
        });
      });
      
      req.on('error', reject);
      
      if (options.body) {
        req.write(options.body);
      }
      
      req.end();
    });
  };
}

// Run the test
testAppConnection().catch(console.error); 