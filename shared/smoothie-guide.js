const PORTIONS={Banana:{amount:'1',unit:'piece',prep:'peeled'},Mango:{amount:'150',unit:'g',prep:'peeled, stone removed'},Spinach:{amount:'30',unit:'g',prep:'washed'},'Peanut butter':{amount:'1',unit:'tbsp',prep:''},Yogurt:{amount:'125',unit:'g',prep:'plain'}};
export function smoothieGuide(selection){
 if(!Array.isArray(selection)||selection.some(name=>!Object.prototype.hasOwnProperty.call(PORTIONS,name)))throw new Error('Choose ingredients from the smoothie list.');
 const names=[...new Set(selection)];
 if(!names.some(name=>['Banana','Mango','Spinach'].includes(name)))throw new Error('Choose a fruit or spinach as the base of your blend.');
 const ingredients=names.map(name=>({name,...PORTIONS[name]}));
 ingredients.push({name:'Water',amount:names.includes('Yogurt')?'150':'200',unit:'ml',prep:'plus a little more if needed'});
 return {title:names.join(' + ')+' smoothie',servings:2,minutes:5,ingredients,allergens:[...(names.includes('Peanut butter')?['peanuts']:[]),...(names.includes('Yogurt')?['milk']:[])],steps:[
 'Prepare and measure the ingredients as listed. Remove fruit peel and stones; wash the spinach if using it.',
 'Add the water to a blender, then the prepared ingredients. Secure the lid before switching on.',
 'Blend until smooth, about 30–60 seconds. Switch off before checking the texture. Add water a tablespoon at a time if it is too thick; keep within the blender’s fill limit.',
 'Divide between two small glasses and serve. Keep hands and utensils away from moving blades.'
 ]};
}
