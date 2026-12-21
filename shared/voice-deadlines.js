// Track one current deadline. A late event for an earlier turn cannot clear it.
export function voiceDeadline({ set = setTimeout, clear = clearTimeout } = {}) {
  let timer;
  let owner = null;
  function cancel() {
    clear(timer);
    timer = undefined;
    owner = null;
  }
  return {
    cancel,
    wait(key, ms, onTimeout) {
      cancel();
      owner = key;
      timer = set(() => {
        owner = null;
        timer = undefined;
        onTimeout();
      }, ms);
    },
    resolve(key) {
      if (owner === null || (owner !== '' && key !== '' && owner !== key)) return false;
      cancel();
      return true;
    },
  };
}
