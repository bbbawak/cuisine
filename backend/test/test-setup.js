import { io as ioClient } from 'socket.io-client';
import assert from 'assert';
import { testRecipe } from './data/test-recipe.js';
import { server } from './test-server.js';

describe('Social Cooking Features', () => {
  let socket1, socket2;
  const testSessionId = 'test-session-123';
  const serverUrl = 'http://localhost:3001'; // Use test port
  
  before((done) => {
    // Connect two clients to simulate multiple users
    socket1 = ioClient(serverUrl);
    socket2 = ioClient(serverUrl);
    
    let connected = 0;
    const checkDone = () => {
      connected++;
      if (connected === 2) done();
    };
    
    socket1.on('connect', checkDone);
    socket2.on('connect', checkDone);
  });

  after((done) => {
    socket1.close();
    socket2.close();
    server.close(done);
  });

  describe('Cooking Session', () => {
    it('should allow multiple users to join a session', (done) => {
      let joined = 0;
      const checkDone = () => {
        joined++;
        if (joined === 2) done();
      };

      socket1.emit('join-cooking-session', testSessionId);
      socket2.emit('join-cooking-session', testSessionId);

      socket1.on('user-joined', (data) => {
        assert.ok(data.userId);
        checkDone();
      });

      socket2.on('user-joined', (data) => {
        assert.ok(data.userId);
        checkDone();
      });
    });

    it('should sync cooking progress between users', (done) => {
      const progressData = {
        sessionId: testSessionId,
        progress: 50,
        step: 2
      };
      
      socket2.on('cooking-update', (data) => {
        assert.equal(data.progress, 50);
        assert.equal(data.step, 2);
        done();
      });

      socket1.emit('cooking-progress', progressData);
    });

    it('should share cooking tips between users', (done) => {
      const tipData = {
        sessionId: testSessionId,
        tip: "Test cooking tip"
      };
      
      socket2.on('new-tip', (data) => {
        assert.equal(data.tip, "Test cooking tip");
        done();
      });

      socket1.emit('share-tip', tipData);
    });
  });

  describe('Recipe Features', () => {
    it('should handle recipe data correctly', (done) => {
      assert.equal(testRecipe.steps.length, 4);
      assert.equal(testRecipe.ingredients.length, 2);
      done();
    });
  });
}); 