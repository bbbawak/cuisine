// Photographs that show the dish they are used for. Each one was checked against its Wikimedia Commons file page
// on 13 November 2026 for the author, the licence and what the file shows. They replace a picture that did not look
// like the dish: an AI render of raw ingredients for Egusi Soup, a generic green purée for Ndolé, a banquet crowd for
// Ekoki. The files are copies stored under web/photos, resized, and the credit line carries author and licence.
const PREPARATION = 'Not a photograph of this exact preparation.';

export const VERIFIED_PHOTOS = {
  ndole: {
    image: '/photos/ndole-coco-lago.jpg',
    credit: 'Photo: Coco lago · CC BY-SA 4.0 · Wikimedia Commons',
    license: 'CC BY-SA 4.0',
    file: 'https://commons.wikimedia.org/wiki/File:Ndol%C3%A8_%C3%A0_la_viande,_morue_et_crevettes.jpg',
    label: `Wikimedia Commons photograph of ndolé with shrimp, plantain and miondo. ${PREPARATION}`,
  },
  egusi: {
    image: '/photos/egusi-soup-onyenachi64.jpg',
    credit: 'Photo: Onyenachi64 · CC BY-SA 4.0 · Wikimedia Commons',
    license: 'CC BY-SA 4.0',
    file: 'https://commons.wikimedia.org/wiki/File:Egusi_soup_with_pounded_yam_and_assorted_meats.jpg',
    label: `Wikimedia Commons photograph of egusi soup with pounded yam. ${PREPARATION}`,
  },
  koki: {
    image: '/photos/koki.jpg',
    credit: 'Photo: Adesolive · CC0 · Wikimedia Commons',
    license: 'CC0',
    file: 'https://commons.wikimedia.org/wiki/File:Koki_Beans.jpg',
    label: `Wikimedia Commons photograph of koki beans steamed in banana leaves, with plantain. ${PREPARATION}`,
  },
};
// An older copy of the same dish (a saved draft in a database) shows the same picture.
VERIFIED_PHOTOS['egusi-2'] = VERIFIED_PHOTOS.egusi;

export function verifiedPhoto(id) {
  return VERIFIED_PHOTOS[id] || null;
}
