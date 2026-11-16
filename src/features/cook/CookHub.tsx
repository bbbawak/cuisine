import { useRouter } from 'expo-router';
import React from 'react';
import { CookingBoard } from '@/features/cook/CookingBoard';
import { GroupRow, MenuGroup, Page } from '@/features/menu/ui';

// Cook: what is in progress, what is planned, and the quickest ways to start something now.
export function CookHub() {
  const router = useRouter();
  return <Page title="Cook" subtitle="Pick up where you left off, or start something now.">
    <CookingBoard />
    <MenuGroup title="Start cooking">
      <GroupRow icon="basket" title="Cook with what I have" body="Compare your pantry with every recipe, and see what is missing" onPress={() => router.push('/home/ingredients-discovery?pantry=1' as never)} />
      <GroupRow icon="clock" title="Quick dinner" body="Dinners on the table in 30 minutes or less" onPress={() => router.push('/explore?meal=dinner&time=30&mode=all' as never)} />
      <GroupRow icon="flame" title="No oven needed" body="Dinners written without baking, roasting, or broiling" onPress={() => router.push('/explore?q=dinner%20without%20an%20oven&mode=all' as never)} />
      <GroupRow icon="mic" title="Ask Cuisine" body="Say what you want, or what went wrong" onPress={() => router.push('/home/assistant' as never)} />
    </MenuGroup>
    <MenuGroup title="Plan and shop">
      <GroupRow icon="cal" title="Meal plan" body="Choose meals for the week" onPress={() => router.push('/home/meal-plan' as never)} />
      <GroupRow icon="cart" title="Groceries" body="What is still missing for your plan" onPress={() => router.push('/cookbook/shopping' as never)} />
    </MenuGroup>
  </Page>;
}
