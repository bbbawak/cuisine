// Panels cut from the supplied six-dish reference. They are about 336 pixels square.
// Cuisine did not generate these through the image service.
const plate = (file, label) => ({
  image: `/photos/${file}`,
  label,
});

export const REFERENCE_PLATES = {
  'green-chicken-curry': plate('ref-green-chicken-curry.jpg', 'AI-style plate supplied as the photography reference. Not a photograph of this exact preparation.'),
  'tagliatelle-ragu': plate('ref-tagliatelle.jpg', 'AI-style plate supplied as the photography reference. Not a photograph of this exact preparation.'),
  'salmon-asparagus': plate('ref-salmon-asparagus.jpg', 'AI-style plate supplied as the photography reference. Not a photograph of this exact preparation.'),
  'ndole-shrimp': plate('ref-ndole-shrimp.jpg', 'AI-style plate supplied as the photography reference. Not a photograph of this exact preparation.'),
  'fried-chicken': plate('ref-fried-chicken.jpg', 'AI-style plate supplied as the photography reference. Not a photograph of this exact preparation.'),
  ratatouille: plate('ref-ratatouille.jpg', 'AI-style plate supplied as the photography reference. Not a photograph of this exact preparation.'),
};

export function referencePlate(id) {
  return REFERENCE_PLATES[id] || null;
}
