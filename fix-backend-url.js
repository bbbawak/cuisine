// Quick test to determine the correct LiveKit URL for React Native
const os = require('os');

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const interface of interfaces[name]) {
      if (interface.family === 'IPv4' && !interface.internal) {
        return interface.address;
      }
    }
  }
  return 'localhost';
}

const localIP = getLocalIP();
console.log('🌐 Network Information:');
console.log('   Local IP:', localIP);
console.log('   LiveKit should be accessible at:');
console.log('   - From localhost: ws://localhost:7880');
console.log('   - From network:', `ws://${localIP}:7880`);
console.log('   - From React Native simulator:', `ws://${localIP}:7880`);

console.log('\n🔧 Backend should return:');
console.log(`   url: "ws://${localIP}:7880"`);

// Test connection to both
const WebSocket = require('ws');

async function testConnections() {
  console.log('\n🧪 Testing connections...');
  
  // Test localhost
  try {
    const ws1 = new WebSocket('ws://localhost:7880');
    await new Promise((resolve, reject) => {
      ws1.on('open', () => {
        console.log('✅ localhost:7880 - accessible');
        ws1.close();
        resolve();
      });
      ws1.on('error', reject);
      setTimeout(() => reject(new Error('timeout')), 3000);
    });
  } catch (e) {
    console.log('❌ localhost:7880 - failed:', e.message);
  }
  
  // Test network IP
  try {
    const ws2 = new WebSocket(`ws://${localIP}:7880`);
    await new Promise((resolve, reject) => {
      ws2.on('open', () => {
        console.log(`✅ ${localIP}:7880 - accessible`);
        ws2.close();
        resolve();
      });
      ws2.on('error', reject);
      setTimeout(() => reject(new Error('timeout')), 3000);
    });
  } catch (e) {
    console.log(`❌ ${localIP}:7880 - failed:`, e.message);
  }
}

testConnections().catch(console.error); 