// Self-contained everyday requests. Other wording stays with the conversational model.
export function everydayReply(message, now = new Date(), locale = undefined) {
  const text = String(message).trim().toLowerCase().replace(/^(?:hey[, ]+)?chloe[, ]+/i, '').replace(/[?!]+$/, '').replace(/’/g, "'");
  if (/^(?:what time is it(?: now)?|what's the time)$/.test(text)) {
    return 'It’s ' + new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(now) + '.';
  }
  if (/^(?:what(?:'s| is) (?:the date today|today's date)|what day is it today)$/.test(text)) {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(now) + '.';
  }
  const match = text.match(/^(?:what is|what's|calculate|what does)\s+(-?\d+(?:\.\d+)?)\s*(plus|minus|times|multiplied by|divided by|[+*/×÷-])\s*(-?\d+(?:\.\d+)?)(?: equal)?$/);
  if (!match) return '';
  const a = Number(match[1]), b = Number(match[3]);
  let result;
  switch (match[2]) {
    case '+': case 'plus': result = a + b; break;
    case '-': case 'minus': result = a - b; break;
    case 'times': case 'multiplied by': case '*': case '×': result = a * b; break;
    default:
      if (!b) return 'Division by zero is undefined.';
      result = a / b;
  }
  if (!Number.isFinite(result) || Math.max(Math.abs(a), Math.abs(b), Math.abs(result)) > Number.MAX_SAFE_INTEGER) return '';
  return new Intl.NumberFormat(locale, {maximumSignificantDigits: 14}).format(result) + '.';
}
