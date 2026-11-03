import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

export type Audience = 'public' | 'friends' | 'followers' | 'private';
export type PostKind = 'meal' | 'discussion' | 'tip' | 'question' | 'story';
export const POST_KINDS: { id: PostKind; label: string; prompt: string }[] = [
  { id: 'meal', label: 'Something I cooked', prompt: 'The story of the meal' },
  { id: 'tip', label: 'A tip', prompt: 'A trick that makes this easier' },
  { id: 'question', label: 'A question', prompt: 'What would you like to ask other cooks?' },
  { id: 'discussion', label: 'A discussion', prompt: 'Start a conversation about food' },
  { id: 'story', label: 'A success story', prompt: 'What finally worked for you?' },
];
export type FeedComment = { id: string; authorName: string; text: string; parentId?:string|null; createdAt: string };
export type Post = {
  id: string;
  authorName: string;
  username: string;
  text: string;
  photos: string[];
  video?: { url: string } | null;
  sourcePost?:{id:string;authorName:string;username:string;video:boolean}|null;
  kind?: PostKind;
  recipeId: string;
  recipeTitle: string;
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
