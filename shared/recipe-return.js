export function recipeReturn(value){return typeof value==='string'&&!/[\r\n]/.test(value)&&/^\/cookbook\/(?:(?:create|ai-recipe)(?:\?|$)|edit\/[a-zA-Z0-9-]+(?:\?|$))/.test(value)?value:'/home';}
