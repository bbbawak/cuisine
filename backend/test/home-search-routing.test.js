import assert from 'node:assert/strict';
import { submittedDishHit, dishDestination } from '../../shared/dish-suggestions.js';
import { dishRecipePlan } from '../../shared/dish-recipe-plan.js';
import { recipes } from '../data.js';
import { occasionMenus } from '../../shared/occasion-menus.js';
import { fitsTime } from '../../shared/recipe-filters.js';
import { featuredCategories, slideMatches } from '../../shared/home-slideshow.js';

describe('homepage search submission', () => {
  it('opens a corrected dish when the suggestion belongs to the current query', () => {
    const hit = { name: 'Githeri', recipeId: 'githeri' };
    assert.equal(submittedDishHit('githeru', { query: 'githeru', didYouMean: 'Githeri' }, [hit]), hit);
    assert.equal(submittedDishHit('githeru', { query: 'mofongo', didYouMean: 'Githeri' }, [hit]), null);
  });

  it('keeps dietary, ingredient and serving requests in filtered search', () => {
    const hit = { name: 'Githeri', recipeId: 'githeri' };
    for (const query of ['vegan Githeri', 'Githeri without peanuts', 'Githeri for 8', 'Githeri under 20 min']) {
      assert.equal(submittedDishHit(query, { query, didYouMean: 'Githeri' }, [hit]), null, query);
    }
  });

  it('preserves a requested country for exact and corrected suggestion links', () => {
    const hit = { id: 'dish:jollof', kind: 'dish', dishId: 'jollof', name: 'Jollof', countryCodes: ['NG', 'CM'], recipeId: 'jollof' };
    assert.equal(dishDestination(hit, 'cameroon jellof'), '/home/dish/jollof?country=CM');
    assert.equal(dishDestination(hit, 'Nigerian jollof'), '/home/dish/jollof?country=NG');
    assert.equal(dishDestination(hit), '/home/dish/jollof');
  });

  it('provides complete Ramen and Diwali recipes and includes soaking in time filters', () => {
    const ramen = recipes.find(recipe => recipe.id === 'chicken-shoyu-ramen');
    assert.ok(ramen.ingredients.length >= 8 && ramen.steps.length >= 4);
    assert.equal(ramen.aiAssisted, true);
    for (const [, ids] of occasionMenus.Diwali) {
      for (const id of ids) {
        const recipe = recipes.find(item => item.id === id);
        assert.ok(recipe?.ingredients.length && recipe.steps.length, id);
      }
    }
    const hit = { kind: 'dish', dishId: 'ramen', name: 'Ramen', countryCodes: ['JP'], recipeId: 'chicken-shoyu-ramen' };
    assert.equal(dishDestination(hit, 'ramen'), '/home/recipe/chicken-shoyu-ramen');
    assert.equal(dishDestination(hit, 'miso ramen'), '/home/dish/ramen?q=miso+ramen');
    const plan = dishRecipePlan({ dishName: 'Ramen', recipes: [ramen], query: 'miso ramen' });
    assert.equal(plan.action, 'prepare');
    assert.equal(plan.prepare, 'miso ramen');
    assert.equal(plan.others[0].id, 'chicken-shoyu-ramen');
    assert.equal(dishRecipePlan({ dishName: 'Ramen', recipes: [ramen], query: '' }).action, 'show');
    assert.equal(dishRecipePlan({ dishName: 'Ramen', recipes: [], query: '' }).action, 'prepare');
    const sweet = recipes.find(recipe => recipe.id === 'hol-gulab-jamun');
    assert.equal(sweet.minutes, 75);
    assert.equal(fitsTime(sweet, 60), false);
  });

  it('adds regions and cuisines from actual featured recipes', () => {
    const recipe = { cuisine: 'Peruvian', regions: ['South America'] };
    assert.deepEqual(featuredCategories([recipe]), ['All dishes', 'South America', 'Peruvian']);
    assert.equal(slideMatches(recipe, 'South America'), true);
    assert.equal(slideMatches(recipe, 'American'), false);
  });
});
