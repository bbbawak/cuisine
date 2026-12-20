// A still image must be explicitly authorized before it is transmitted.
export function canSendChloePhoto(body) {
  return body?.adultConfirmed === true && body?.consent === true;
}
export function isHotOilPhoto(text) {
  return /\b(?:oil|deep.?fry|frying|grease)\b/i.test(String(text || ''));
}
export function chloePhotoSubject(text, recent = '') {
  const request = String(text || '').trim();
  if (!request || !/\b(?:photo|picture|camera|look at|take a look|can you see|show you|does (?:this|it) look|how does (?:this|it) look)\b/i.test(request)) return '';
  if (/\b(?:show me|find me|generate|draw|search for)\b.*\b(?:photo|picture|image)\b/i.test(request)) return '';
  if (isHotOilPhoto(request + ' ' + recent)) return 'the oil';
  if (/\b(?:chop|slice|dice|cut)\w*\b/i.test(request + ' ' + recent)) return 'your chopped ingredients';
  if (/\b(?:label|spice|package|ingredient)\b/i.test(request + ' ' + recent)) return 'the ingredient or its label';
  return 'what you are preparing';
}
