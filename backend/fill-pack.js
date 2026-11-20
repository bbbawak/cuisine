export function pack(country, cuisine, code, text) {
  const dishes = text.trim().split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const [kind, title, extra = ''] = line.split('|');
    return [kind.trim(), title.trim(), extra.trim()];
  });
  return { country, cuisine, code, dishes };
}
