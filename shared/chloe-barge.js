/** Speech that starts while Chloe is still talking replaces that reply.
 * The first moments of playback are her own voice reaching the mic. */
export function shouldBarge({ playing = false, playedForMs = null } = {}) {
  if (!playing) return false;
  if (playedForMs == null) return true;
  return playedForMs >= 400;
}
