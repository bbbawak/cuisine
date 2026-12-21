// Chloe requests responses only after accepting a transcript. Serialize those
// requests across interruptions so a new request cannot race a cancellation.
// The session may already be speaking (create_response is on). A new reply waits
// until that response ends, the same way a hands-free call takes one turn at a time.
export function createLiveReplyQueue(send, { onFailure = (_turn, _reason) => {}, timeoutMs = 30000 } = {}) {
  let active = false;
  let cancelling = false;
  let queued = null;
  let inflight = null;
  let owner = null;
  let requestId = '';
  let sequence = 0;
  let timer;
  let cancelTimer;
  let expectTimer;
  const settled = new Set();
  let anonSettled = false;
  let ownResponseId = '';
  let serverResponseId = '';
  let holdingFloor = false;
  let expectingServer = false;

  function reset() {
    clearTimeout(timer);
    clearTimeout(cancelTimer);
    requestId = '';
    owner = null;
    inflight = null;
    ownResponseId = '';
    active = false;
    cancelling = false;
  }

  // A completion with no id is the reply this queue is waiting on.
  // A completion for some other response must not clear the reply now speaking.
  function finish(responseId = '', settling = false) {
    const id = String(responseId || '');
    if (id && id === serverResponseId) serverResponseId = '';
    if (id && active && settled.has(id) && !settling && id !== ownResponseId) return;
    if (id && active && !ownResponseId) {
      if (!settling && settled.has(id)) return;
      ownResponseId = id;
    }
    if (id && active && ownResponseId && id !== ownResponseId) return;
    if (id && !active && !cancelling && !queued) return;
    const startingOurs = Boolean(queued);
    reset();
    const next = queued;
    queued = null;
    if (next) start(next);
    else if (!startingOurs) holdingFloor = holdingFloor && Boolean(id);
  }

  function fail(reason) {
    const turn = owner;
    const retrying = Boolean(queued);
    finish();
    if (!retrying) onFailure(turn, reason);
  }

  function start(request) {
    active = true;
    cancelling = false;
    holdingFloor = false;
    expectingServer = false;
    ownResponseId = '';
    inflight = request;
    owner = request.turn;
    requestId = 'chloe-reply-' + ++sequence;
    timer = setTimeout(() => fail('timeout'), timeoutMs);
    timer.unref?.();
    send({ ...request.event, event_id: requestId });
  }

  function cancel() {
    if (active && !cancelling) {
      cancelling = true;
      send({ type: 'response.cancel' });
    }
  }

  function hold(next) {
    if (next) queued = next;
    if (!cancelling) {
      cancelling = true;
      send({ type: 'response.cancel' });
    }
    clearTimeout(cancelTimer);
    cancelTimer = setTimeout(() => {
      if (cancelling && !active) finish();
    }, 1200);
    cancelTimer.unref?.();
  }

  return {
    activeTurn: () => owner,
    send(event, turn) {
      if (event?.type === 'response.create') {
        if (serverResponseId || expectingServer) {
          queued = { event, turn };
          if (serverResponseId && !cancelling) hold(queued);
          return;
        }
        if (!active && !cancelling) start({ event, turn });
        else {
          queued = { event, turn };
          if (active) cancel();
        }
      } else if (event?.type === 'response.cancel') {
        queued = null;
        if (active) cancel();
        else hold(null);
      } else {
        send(event);
      }
    },
    finish,
    // The session starts its own reply as soon as the cook stops. Hold the floor
    // until that reply exists, then cancel it before we speak a verified line.
    blockForServerReply() {
      holdingFloor = true;
      expectingServer = !serverResponseId;
      if (serverResponseId && !cancelling) hold(queued);
      clearTimeout(expectTimer);
      expectTimer = setTimeout(() => {
        if (!expectingServer) return;
        expectingServer = false;
        if (!active && !cancelling && !serverResponseId && queued) {
          const next = queued;
          queued = null;
          start(next);
        }
      }, 800);
      expectTimer.unref?.();
    },
    noteCreated(responseId = '') {
      anonSettled = false;
      const id = String(responseId || '');
      if (active && !ownResponseId) {
        ownResponseId = id;
        expectingServer = false;
        return;
      }
      if (!id || active) return;
      serverResponseId = id;
      expectingServer = false;
      if (holdingFloor || queued) hold(queued);
    },
    // The response ended because it was cancelled, either by us or by the server
    // when the cook spoke. Drop that request so it cannot time out as a failure.
    // The same response id must not wipe the reply that just started.
    settleCancelled(responseId = '') {
      const id = String(responseId || '');
      if (id) {
        if (settled.has(id)) return;
        settled.add(id);
      } else if (anonSettled) return;
      else anonSettled = true;
      if (!active && !cancelling && !queued) return;
      finish(id, true);
    },
    // The provider still has the previous response open. Keep this reply and wait.
    // An unnamed rejection, while this request is the only one we know about, is
    // the reply that is just starting. Cancelling it leaves the cook in silence.
    defer(eventId = '') {
      const id = String(eventId || '');
      if (!inflight && !active) return false;
      if (id && requestId && id !== requestId) return false;
      if (!id && !serverResponseId && active && !cancelling) return true;
      const again = queued || (cancelling ? null : inflight);
      clearTimeout(timer);
      requestId = '';
      owner = null;
      inflight = null;
      active = false;
      hold(again);
      return true;
    },
    // A cancel found nothing speaking. Send the reply that was waiting.
    releaseIfIdle() {
      if (cancelling && !active) finish();
    },
    reject(eventId) {
      if (!requestId || eventId !== requestId) return false;
      fail('rejected');
      return true;
    },
    close() {
      queued = null;
      holdingFloor = false;
      expectingServer = false;
      clearTimeout(expectTimer);
      reset();
    },
  };
}
