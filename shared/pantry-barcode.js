// The product lookup accepts 8–14 digits; never follow scanned text as a link.
export function productBarcode(value) {
  const digits = String(value ?? '').trim().replace(/[ -]/g, '');
  return /^\d{8,14}$/.test(digits) ? digits : '';
}
export function takeProductBarcode(ticket, value) {
  if (ticket.consumed) return '';
  const code = productBarcode(value);
  if (code) ticket.consumed = true;
  return code;
}
export function barcodeCameraState(permission, asking, failed) {
  if (failed) return 'blocked';
  if (!permission || asking) return 'checking';
  if (permission.granted) return 'camera';
  return permission.canAskAgain ? 'ask' : 'blocked';
}
