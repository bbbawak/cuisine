export interface Recipe {
  id: string;
  title: string;
  description: string;
  coverImage: string;
  videoUrl?: string;
  ingredients: Ingredient[];
  steps: Step[];
  duration: number; // in minutes
  servings: number;
  difficulty: 'easy' | 'medium' | 'hard';
  category: RecipeCategory[];
  calories: number;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  likes: number;
  saved: boolean;
  createdAt: string;
  tags: string[];
}

export interface Ingredient {
  id: string;
  name: string;
  quantity: number;
  unit: string;
}

export interface Step {
  id: string;
  order: number;
  description: string;
  image?: string;
  timer?: number; // in seconds
}

export type RecipeCategory = 
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'dessert'
  | 'snack'
  | 'drink'
  | 'appetizer'
  | 'salad'
  | 'soup'
  | 'main'
  | 'side';

export interface User {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatar: string;
  followers: number;
  following: number;
  recipes: number;
  savedRecipes: string[];
  achievements: Achievement[];
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  progress?: number;
  total?: number;
}

export interface Comment {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  createdAt: string;
  likes: number;
}

export interface PantryItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  expirationDate?: string;
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  image: string;
  startDate: string;
  endDate: string;
  participants: number;
  isCompleted: boolean;
  reward: string;
} 