import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

export type Audience = 'public' | 'friends' | 'followers' | 'private';
export type PostKind = 'meal' | 'discussion' | 'tip' | 'question' | 'story';
export const POST_KINDS: { id: PostKind; label: string; prompt: string }[] = [
  { id: 'meal', label: 'Cooked this', prompt: 'What did you cook, discover, or want to ask?' },
  { id: 'tip', label: 'Tip', prompt: 'What did you cook, discover, or want to ask?' },
  { id: 'question', label: 'Question', prompt: 'What did you cook, discover, or want to ask?' },
  { id: 'discussion', label: 'Discussion', prompt: 'What did you cook, discover, or want to ask?' },
  { id: 'story', label: 'Cooking story', prompt: 'What did you cook, discover, or want to ask?' },
];
export type FeedComment = { id: string; authorName: string; text: string; parentId?:string|null; createdAt: string };
export type Post = {
  id: string;
  durable?:boolean;
  authorName: string;
  username: string;
  text: string;
  photos: string[];
  video?: { url: string; cover?: string; captions?: { start: number; end: number; text: string }[]; captionsBurnedIn?: boolean } | null;
  sourcePost?:{id:string;authorName:string;username:string;video:boolean}|null;
  kind?: PostKind;
  recipeId: string;
  recipeRevision?: string;
  recipeTitle: string;
  meals?:string[];
  meal?: '' | 'breakfast' | 'lunch' | 'dinner';
  cuisine?: string;
  minutes?: number;
  audience: Audience;
  createdAt: string;
  friend: boolean;
  likes: number;
  liked: boolean;
  comments: FeedComment[];
  authorId: string;
  isPrivate?: boolean;
  youFollow?: boolean;
  youPending?: boolean;
};

export async function feedCall<T>(path: string, init?: RequestInit): Promise<T> {
  return requestJson<T>(`${getApiUrl()}/api${path}`, init, 'The feed could not be updated.');
}

export function viewerQuery(you: { id: string; name: string; username?: string }) {
  return `personId=${encodeURIComponent(you.id)}&name=${encodeURIComponent(you.name)}&username=${encodeURIComponent(you.username || '')}`;
}

export function threadComments(comments:FeedComment[]){const roots=comments.filter(comment=>!comment.parentId||!comments.some(parent=>parent.id===comment.parentId));return roots.flatMap(root=>[root,...comments.filter(comment=>comment.parentId===root.id)]);}
