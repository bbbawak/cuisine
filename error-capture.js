if (typeof window !== 'undefined') {
  const show = (text) => {
    const pre = document.createElement('pre');
    pre.style.cssText = 'color:#fff;background:#111;white-space:pre-wrap;padding:24px;font-size:14px;';
    pre.textContent = text;
    document.body.appendChild(pre);
  };
  window.addEventListener('error', (event) => {
    show((event.error && event.error.stack) || event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    show(String((reason && (reason.stack || reason.message)) || reason));
  });
}
