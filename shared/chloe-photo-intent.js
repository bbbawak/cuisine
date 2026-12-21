// Recognize requests to look, rather than opening a camera for ordinary cooking questions.
export function chloePhotoSubject(message, recent = '') {
  const ask = String(message || '').trim().replace(/^(?:hey[, ]+)?chloe[, ]+/i, '').replace(/\b(?:yiou|yoiu|yuo)\b/gi, 'you');
  const visual = ask.match(/^does (?:this|my|the) ([\p{L} -]{1,40}) look (?:right|ready|done|cooked|thick enough)[.!?]*$/iu);
  if (visual) return 'the ' + visual[1].trim();
  if (/^is this .+ or .+[?!.]*$/i.test(ask) && /\b(?:milk|cream|flour|label|package|bottle|can)\b/i.test(ask)) return 'the product label';
  if (!/^(?:can|could|would) you (?:check (?:it|this|that)(?: out)?|look at (?:it|this|that|my (?:pan|pot|food))|see (?:my (?:pan|pot|food)|what (?:it|this) looks like))(?: (?:(?:for|fir) me|please))*[.?!]?$/i.test(ask)
    && !/^(?:can|could|would) you (?:look|check) (?:if|whether) (?:the |my )?(?:oil|pan) is hot enough[.?!]?$/i.test(ask)) return '';
  return isHotOilPhoto(`${ask} ${recent}`) ? 'the oil in your pan' : 'the food or step you’re working on';
}

export function isHotOilPhoto(text) {
  const value = String(text || '');
  return /\b(?:hot|heat|shimmer\w*|smok\w*|temperature)\b/i.test(value) && /\boil\b/i.test(value)
    || /\boil in your pan\b/i.test(value);
}

export function canSendChloePhoto(request) {
  return request?.adultConfirmed === true && request?.consent === true;
}
