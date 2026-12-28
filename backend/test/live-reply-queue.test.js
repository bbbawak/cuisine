import assert from 'node:assert/strict';
import { createLiveReplyQueue } from '../../shared/live-reply-queue.js';

describe('Chloe live response ordering', () => {
  it('waits for cancellation before answering the latest turn and keeps its owner', () => {
    const events = [];
    const queue = createLiveReplyQueue(event => events.push(event));
    const first = { type: 'response.create', response: { instructions: 'first' } };
    const second = { type: 'response.create', response: { instructions: 'second' } };
    const third = { type: 'response.create', response: { instructions: 'third' } };
    queue.send(first, 1);
    queue.send({ type: 'response.cancel' }, 2);
    queue.send(second, 2);
    queue.send({ type: 'response.cancel' }, 3);
    queue.send(third, 3);
    assert.deepEqual(events, [{ ...first, event_id: 'chloe-reply-1' }, { type: 'response.cancel' }]);
    assert.equal(queue.activeTurn(), 1);
    queue.finish();
    assert.deepEqual(events, [{ ...first, event_id: 'chloe-reply-1' }, { type: 'response.cancel' }, { ...third, event_id: 'chloe-reply-2' }]);
    assert.equal(queue.activeTurn(), 3);
  });

  it('releases the next spoken reply when the provider rejects a response request', () => {
    const events = [];
    const failures = [];
    const queue = createLiveReplyQueue(event => events.push(event), { onFailure: (...result) => failures.push(result) });
    queue.send({ type: 'response.create' }, 1);
    queue.send({ type: 'response.create' }, 2);
    assert.equal(queue.reject('unrelated-event'), false);
    assert.equal(queue.activeTurn(), 1);
    assert.equal(queue.reject(events[0].event_id), true);
    assert.equal(queue.activeTurn(), 2);
    assert.deepEqual(failures, []);
    assert.equal(events.filter(event => event.type === 'response.create').length, 2);
    queue.close();
  });

  it('recovers if the reply never returns a completion event', async () => {
    let queue;
    await new Promise(resolve => {
      const keepAlive = setTimeout(resolve, 100);
      queue = createLiveReplyQueue(() => {}, { timeoutMs: 5, onFailure: (turn, reason) => {
        assert.equal(turn, 1);
        assert.equal(reason, 'timeout');
        clearTimeout(keepAlive);
        resolve();
      } });
      queue.send({ type: 'response.create' }, 1);
    });
    assert.equal(queue.activeTurn(), null);
    queue.close();
  });

  it('waits out the response the session already started before speaking the next line', () => {
    const events = [];
    const queue = createLiveReplyQueue(event => events.push(event));
    const reply = { type: 'response.create', response: { instructions: 'cook' } };
    queue.send({ type: 'response.cancel' }, 4);
    queue.send(reply, 4);
    assert.deepEqual(events, [{ type: 'response.cancel' }]);
    queue.finish();
    assert.equal(events[1].type, 'response.create');
    assert.equal(events[1].response.instructions, 'cook');
    assert.equal(queue.activeTurn(), 4);
  });

  it('keeps a rejected reply until the response already in progress ends', () => {
    const events = [];
    const failures = [];
    const queue = createLiveReplyQueue(event => events.push(event), { onFailure: (...result) => failures.push(result) });
    const reply = { type: 'response.create', response: { instructions: 'ideas' } };
    queue.send(reply, 5);
    assert.equal(queue.defer(events[0].event_id), true);
    assert.deepEqual(failures, []);
    assert.equal(events.filter(event => event.type === 'response.cancel').length, 1);
    queue.finish();
    assert.equal(events.filter(event => event.type === 'response.create').length, 2);
    assert.equal(queue.activeTurn(), 5);
  });

  it('does not resurrect an interrupted reply when its busy error arrives late', () => {
    const events = [];
    const queue = createLiveReplyQueue(event => events.push(event));
    queue.send({ type: 'response.create' }, 1);
    queue.send({ type: 'response.cancel' }, 2);
    assert.equal(queue.defer(events[0].event_id), true);
    queue.finish();
    assert.equal(queue.activeTurn(), null);
    assert.equal(events.filter(event => event.type === 'response.create').length, 1);
    queue.send({ type: 'response.create' }, 2);
    assert.equal(queue.activeTurn(), 2);
    queue.close();
  });

  it('waits until the session reply ends before speaking over it', () => {
    const events = [];
    const failures = [];
    const queue = createLiveReplyQueue(event => events.push(event), { onFailure: (...result) => failures.push(result) });
    queue.blockForServerReply();
    queue.noteCreated('resp-auto');
    assert.deepEqual(events.map(event => event.type), ['response.cancel']);
    queue.send({ type: 'response.create', response: { instructions: 'egusi' } }, 3);
    assert.equal(events.filter(event => event.type === 'response.create').length, 0);
    queue.settleCancelled('resp-auto');
    assert.equal(events.filter(event => event.type === 'response.create').length, 1);
    assert.equal(events.at(-1).response.instructions, 'egusi');
    queue.finish('resp-auto');
    assert.equal(queue.activeTurn(), 3);
    assert.deepEqual(failures, []);
    queue.noteCreated('resp-ours');
    queue.finish('resp-ours');
    assert.equal(queue.activeTurn(), null);
    queue.close();
  });

  it('keeps a reply the provider rejected for an unnamed active response', () => {
    const events = [];
    const failures = [];
    const queue = createLiveReplyQueue(event => events.push(event), { onFailure: (...result) => failures.push(result) });
    queue.send({ type: 'response.create', response: { instructions: 'jollof' } }, 4);
    assert.equal(queue.defer(''), true);
    assert.equal(events.filter(event => event.type === 'response.cancel').length, 0);
    queue.noteCreated('resp-ours');
    assert.equal(events.filter(event => event.type === 'response.cancel').length, 0);
    queue.finish('resp-ours');
    assert.equal(queue.activeTurn(), null);
    assert.deepEqual(failures, []);
    assert.equal(events.filter(event => event.type === 'response.create').length, 1);
    queue.close();
  });

  it('drops a reply the server cancelled, without calling it a failed turn', () => {
    const events = [];
    const failures = [];
    const queue = createLiveReplyQueue(event => events.push(event), { onFailure: (...result) => failures.push(result) });
    queue.send({ type: 'response.create', response: { instructions: 'hello' } }, 8);
    queue.settleCancelled('resp-server');
    queue.settleCancelled('resp-server');
    assert.equal(queue.activeTurn(), null);
    assert.deepEqual(failures, []);
    assert.equal(events.filter(event => event.type === 'response.create').length, 1);
    queue.close();
  });

  it('speaks the waiting reply when the cancelled response ends, once', () => {
    const events = [];
    const failures = [];
    const queue = createLiveReplyQueue(event => events.push(event), { onFailure: (...result) => failures.push(result) });
    const reply = { type: 'response.create', response: { instructions: 'ajiaco' } };
    queue.send({ type: 'response.cancel' }, 6);
    queue.send(reply, 6);
    queue.settleCancelled('resp-old');
    assert.equal(events.filter(event => event.type === 'response.create').length, 1);
    assert.equal(events.at(-1).response.instructions, 'ajiaco');
    queue.settleCancelled('resp-old');
    assert.equal(events.filter(event => event.type === 'response.create').length, 1);
    assert.equal(queue.activeTurn(), 6);
    assert.deepEqual(failures, []);
    queue.close();
  });

  it('does not announce a failure when the next reply is already waiting', async () => {
    const failures = [];
    const queue = createLiveReplyQueue(() => {}, { timeoutMs: 15, onFailure: (...result) => failures.push(result) });
    queue.send({ type: 'response.create' }, 1);
    queue.send({ type: 'response.create' }, 2);
    // Wait for the report itself: a busy computer can run both short timers late.
    for (let waited = 0; !failures.length && waited < 2000; waited += 10) await new Promise(resolve => setTimeout(resolve, 10));
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.deepEqual(failures, [[2, 'timeout']]);
    queue.close();
  });

  it('clears the waiting response when the cook mutes or cancels', () => {
    const events = [];
    const queue = createLiveReplyQueue(event => events.push(event));
    queue.send({ type: 'response.create' }, 1);
    queue.send({ type: 'response.create' }, 2);
    queue.send({ type: 'response.cancel' }, 3);
    queue.finish();
    assert.equal(events.filter(event => event.type === 'response.create').length, 1);
    assert.equal(queue.activeTurn(), null);
  });
});
