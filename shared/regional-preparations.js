// Editorial source notes, not a claim that one household represents a country.
const preparations = [{
  dishes: ['jollof', 'jollof rice', 'jellof', 'jellof rice'],
  countries: ['cameroon', 'cameroonian'],
  label: 'A Cameroonian family preparation',
  intro: 'Explore Cameroonian preparations, including family and one-pot methods.',
  summary: 'A documented family preparation with rice cooked separately and combined with sauce.',
  note: 'Precious Core documents her family method: cook the rice separately, then combine it with the sauce. She also describes one-pot preparations in Cameroon. Methods vary within the country.',
  method: 'For this documented household preparation, cook the rice separately before combining it with the tomato sauce. Explain that other Cameroonian cooks use a one-pot method. Do not present this household method as a national rule.',
  source: 'Precious Core · Cameroon Jollof Rice',
  url: 'https://www.preciouscore.com/cameroon-jollof-rice-easy-method/',
}];
export function regionalPreparation(dish, country) {
  const clean = value => String(value || '').toLowerCase().trim().replace(/\s+/g, ' ');
  return preparations.find(item => item.dishes.includes(clean(dish)) && item.countries.includes(clean(country))) || null;
}
