const fs = require('fs');
const path = require('path');

const recipes = [
  ['Spaghetti Aglio e Olio', 'Garlic and olive oil tossed with spaghetti.', 'Italian', ['Vegetarian'], 25, 'Easy', ['quick', 'pasta']],
  ['Margherita Pizza', 'Tomato, mozzarella, and basil on a thin crust.', 'Italian', [], 40, 'Medium', ['pizza']],
  ['Pasta Primavera', 'Pasta with spring vegetables.', 'Italian', ['Vegetarian'], 30, 'Easy', ['pasta', 'quick']],
  ['Ratatouille', 'Slow-cooked summer vegetables.', 'French', ['Vegan'], 60, 'Medium', ['vegetarian']],
  ['French Onion Soup', 'Caramelized onions in broth with melted cheese.', 'French', ['Vegetarian'], 70, 'Medium', ['soup']],
  ['Spanish Tortilla', 'Potato and egg omelette.', 'Spanish', ['Vegetarian', 'Gluten-Free'], 40, 'Easy', ['eggs']],
  ['Greek Salad', 'Tomato, cucumber, olives, and feta.', 'Greek', ['Vegetarian', 'Gluten-Free'], 15, 'Easy', ['quick']],
  ['Chicken Souvlaki', 'Grilled chicken with lemon and oregano.', 'Greek', ['High-Protein'], 35, 'Easy', ['chicken']],
  ['Red Lentil Soup', 'Warm lentils with cumin.', 'Turkish', ['Vegan'], 40, 'Easy', ['soup']],
  ['Chicken Tagine', 'Chicken braised with olives and lemon.', 'Moroccan', [], 75, 'Medium', ['stew']],
  ['Couscous Salad', 'Herbed couscous with vegetables.', 'Moroccan', ['Vegetarian'], 20, 'Easy', ['quick']],
  ['Chana Masala', 'Chickpeas in a spiced tomato sauce.', 'Indian', ['Vegan'], 40, 'Easy', ['spicy']],
  ['Vegetable Biryani', 'Spiced rice with mixed vegetables.', 'Indian', ['Vegetarian'], 55, 'Medium', ['rice']],
  ['Lentil Dal', 'Everyday red lentil dal.', 'Indian', ['Vegan'], 30, 'Easy', ['quick']],
  ['Green Curry', 'Coconut curry with vegetables.', 'Thai', ['Vegan'], 35, 'Medium', ['spicy', 'curry']],
  ['Pad Thai', 'Rice noodles with tamarind and peanuts.', 'Thai', [], 30, 'Medium', ['noodles']],
  ['Vegetable Fried Rice', 'Rice with vegetables and egg.', 'Chinese', ['Vegetarian'], 20, 'Easy', ['quick', 'rice']],
  ['Vegetable Stir-Fry', 'A hot pan of vegetables and garlic.', 'Chinese', ['Vegan'], 15, 'Easy', ['quick']],
  ['Miso Soup', 'Miso, tofu, and green onion.', 'Japanese', ['Vegetarian'], 15, 'Easy', ['soup']],
  ['Salmon Rice Bowl', 'Rice, salmon, and cucumber.', 'Japanese', ['High-Protein', 'Pescatarian'], 25, 'Easy', ['fish']],
  ['Bibimbap', 'Rice with vegetables and a fried egg.', 'Korean', ['Vegetarian'], 30, 'Medium', ['rice']],
  ['Kimchi Stew', 'Soft tofu stew with kimchi.', 'Korean', [], 30, 'Easy', ['spicy', 'soup']],
  ['Pho', 'Rice noodle soup with herbs.', 'Vietnamese', [], 50, 'Medium', ['noodles', 'soup']],
  ['Fresh Spring Rolls', 'Rice paper rolls with herbs and shrimp.', 'Vietnamese', ['Pescatarian'], 25, 'Easy', ['quick']],
  ['Black Bean Tacos', 'Soft tacos with spiced black beans.', 'Mexican', ['Vegan'], 25, 'Easy', ['quick']],
  ['Salsa Verde Chicken', 'Chicken simmered in green salsa.', 'Mexican', ['High-Protein', 'Gluten-Free'], 45, 'Easy', ['chicken']],
  ['Feijoada', 'Black bean stew, served with rice.', 'Brazilian', [], 90, 'Hard', ['stew']],
  ['Cheese Bread', 'Warm cheese bread.', 'Brazilian', ['Vegetarian', 'Gluten-Free'], 35, 'Medium', ['snack']],
  ['Burger Bowl', 'A burger plate without the bun.', 'American', ['High-Protein'], 25, 'Easy', ['beef']],
  ['Avocado Toast', 'Toast with avocado and chili.', 'American', ['Vegetarian'], 10, 'Easy', ['quick']],
  ['Jerk Chicken', 'Grilled chicken with allspice and thyme.', 'Caribbean', [], 50, 'Medium', ['spicy', 'chicken']],
  ['Rice and Peas', 'Coconut rice with kidney beans.', 'Caribbean', ['Vegan'], 40, 'Easy', ['rice']],
  ['Peanut Stew', 'Stew with tomatoes and peanuts.', 'African', ['Vegan'], 45, 'Medium', ['stew']],
  ['Ndole', 'Bitter greens cooked with groundnuts.', 'Cameroon', [], 70, 'Hard', ['greens']],
  ['Jollof Rice', 'Tomato rice cooked with peppers.', 'Nigeria', ['Vegan'], 50, 'Medium', ['rice']],
  ['Egusi Soup', 'Ground melon-seed soup with greens.', 'Nigeria', [], 60, 'Hard', ['soup']],
  ['Groundnut Soup', 'Peanut soup with tomato.', 'Ghana', ['Vegan'], 50, 'Medium', ['soup']],
  ['Waakye', 'Rice and beans cooked together.', 'Ghana', ['Vegan'], 55, 'Medium', ['rice']],
  ['Poulet Moambe', 'Chicken in palm-nut sauce.', 'Congo', [], 80, 'Hard', ['chicken']],
  ['Griot', 'Fried pork with pikliz.', 'Haiti', [], 70, 'Medium', ['pork']],
];

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const idFor = (i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;

const values = recipes.map((r, i) => {
  const diets = r[3].length ? `array[${r[3].map(q).join(',')}]` : 'array[]::text[]';
  const tags = `array[${r[6].map(q).join(',')}]`;
  return `  ('${idFor(i)}', ${q(r[0])}, ${q(r[1])}, ${q(r[2])}, ${diets}, ${r[4]}, 4, '${r[5]}', ${tags})`;
});

const pantryBits = [
  ['onion', '1', 'pcs'],
  ['garlic', '2', 'pcs'],
  ['tomato', '2', 'pcs'],
  ['oil', '2', 'tbsp'],
];

const ings = [];
const steps = [];
recipes.forEach((r, i) => {
  const id = idFor(i);
  pantryBits.forEach((bit, position) => {
    ings.push(
      `  (gen_random_uuid(), '${id}', ${position}, ${q(bit[0])}, ${q(bit[0])}, ${bit[1]}, '${bit[2]}', false, null)`
    );
  });
  steps.push(`  (gen_random_uuid(), '${id}', 0, 'Prep the onion, garlic, and tomato.', null, null)`);
  steps.push(`  (gen_random_uuid(), '${id}', 1, 'Cook everything gently until it smells ready.', null, 600)`);
  steps.push(`  (gen_random_uuid(), '${id}', 2, ${q('Taste, then serve ' + r[0] + '.')}, null, null)`);
});

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
const seed = `
insert into recipes (id, title, description, cuisine, diet, minutes, servings, difficulty, tags, is_public, source)
select id::uuid, title, description, cuisine, diet, minutes, servings, difficulty::difficulty_kind, tags, true, 'seed'
from (values
${values.join(',\n')}
) as t(id, title, description, cuisine, diet, minutes, servings, difficulty, tags);

insert into recipe_ingredients (id, recipe_id, position, name, normalized_name, amount, unit, optional, substitution) values
${ings.join(',\n')};

insert into recipe_steps (id, recipe_id, position, text, image_url, timer_seconds) values
${steps.join(',\n')};

insert into challenges (id, title, description, starts_on, ends_on, reward_badge, reward_points, difficulty, rule) values
  ('10000000-0000-4000-8000-000000000001', '7-Day Vegan Challenge', 'Plant-based for a week.', current_date, current_date + 7, 'Vegan Chef Badge', 0, 'Easy', '{"kind":"diet","diet":"Vegan","days":7}'),
  ('10000000-0000-4000-8000-000000000002', 'Global Cuisine Tour', 'A dish from a different country each day for 5 days.', current_date, current_date + 5, 'World Traveler Badge', 0, 'Medium', '{"kind":"cuisines","days":5}'),
  ('10000000-0000-4000-8000-000000000003', 'Smoothie Marathon', 'Create and share smoothies.', current_date, current_date + 14, 'Blender Master Badge', 0, 'Easy', '{"kind":"smoothies"}'),
  ('10000000-0000-4000-8000-000000000004', 'Weekend Pasta Master', 'Pasta from scratch.', current_date, current_date + 2, null, 500, 'Medium', '{"kind":"tag","tag":"pasta"}'),
  ('10000000-0000-4000-8000-000000000005', 'Duet Challenge', 'Cook on camera with a friend.', current_date, current_date + 14, 'Duet Star Badge', 0, 'Medium', '{"kind":"duet"}');

insert into badges (id, name, description, icon, target) values
  ('20000000-0000-4000-8000-000000000001', 'Rising Star', '10,000 followers', 'star', 10000),
  ('20000000-0000-4000-8000-000000000002', 'Recipe Maven', '50 recipes', 'book', 50),
  ('20000000-0000-4000-8000-000000000003', 'Healthy Eating', '25 recipes under 500 calories', 'heart', 25),
  ('20000000-0000-4000-8000-000000000004', 'Global Tastes', 'Recipes from 10 cuisines', 'globe', 10),
  ('20000000-0000-4000-8000-000000000005', 'Plant Power', '100 vegan recipes', 'leaf', 100),
  ('20000000-0000-4000-8000-000000000006', 'Influencer', '25,000 followers', 'megaphone', 25000),
  ('20000000-0000-4000-8000-000000000007', 'Quick Meals', '50 recipes under 30 minutes', 'clock', 50),
  ('20000000-0000-4000-8000-000000000008', 'Noodle Master', '25 noodle recipes', 'noodles', 25),
  ('20000000-0000-4000-8000-000000000009', 'Spice King', '30 spicy recipes', 'flame', 30),
  ('20000000-0000-4000-8000-00000000000a', 'Umami Expert', '50 savory recipes', 'bowl', 50),
  ('20000000-0000-4000-8000-00000000000b', 'Video Star', '20 recipe videos over 10,000 views', 'video', 20),
  ('20000000-0000-4000-8000-00000000000c', 'Master Chef', 'Unlock every other badge', 'crown', 11);

insert into groups (id, name, description, tags) values
  ('30000000-0000-4000-8000-000000000001', 'Neighborhood Cooks', 'Cooks sharing seasonal meals nearby.', array['local','seasonal','sustainable']),
  ('30000000-0000-4000-8000-000000000002', 'Pasta Club', 'From dough to sauce, together.', array['italian','pasta','techniques']);

insert into events (id, group_id, title, starts_at, location) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Saturday market cookout', now() + interval '7 days', 'City market'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'Fresh pasta night', now() + interval '10 days', 'Community kitchen');
`;

const out = path.join(__dirname, '../supabase/migrations/20261014000000_init.sql');
fs.writeFileSync(out, schema + '\n' + seed);
console.log('wrote', out, recipes.length);
