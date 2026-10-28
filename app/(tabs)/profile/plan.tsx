import { useRouter } from 'expo-router';
import React from 'react';
import { Rise } from '@/kit/Motion';
import { kitchen } from '@/lib/kitchen';
import { MenuRow, Page, useLoad } from '@/features/menu/ui';

type Day = { title?: string };

export default function PlanScreen() {
  const router = useRouter();
  const load = React.useCallback(async () => {
    const [stored, shop] = await Promise.all([kitchen.mealPlan(), kitchen.shop()]);
    const body = stored as { days?: Day[] } | null;
    const days = (body?.days || []).map((day) => day.title).filter(Boolean) as string[];
    const left = shop.filter((item) => !item.done).length;
    return { days, left };
  }, []);
  const { data } = useLoad(load);
  const days = data?.days || [];
  const left = data?.left || 0;
  const rows = [
    { title: "This week's dinners", body: days.length ? days.join(', ') : '', href: '/home/meal-plan' },
    { title: 'Meal prep', body: '', href: '/home/prep' },
    { title: 'Allergies and goals', body: '', href: '/profile/life' },
    { title: 'Celebration', body: '', href: '/home/celebration' },
    { title: 'Shopping list', body: left ? `${left} to buy` : '', href: '/cookbook/shopping' },
  ];

  return (
    <Page title="Meal plan">
      {rows.map((row, index) => (
        <Rise key={row.title} index={index}>
          <MenuRow title={row.title} body={row.body || undefined} onPress={() => router.push(row.href)} />
        </Rise>
      ))}
    </Page>
  );
}
