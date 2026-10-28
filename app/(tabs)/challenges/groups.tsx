import React from 'react';
import { GroupsBoard } from '@/features/community/GroupsBoard';
import { Page } from '@/features/menu/ui';

export default function GroupsScreen() {
  return (
    <Page title="Groups" subtitle="Search every cook. Inside a group, search a name or @username. Public groups join immediately. Private groups and private accounts wait for a yes.">
      <GroupsBoard />
    </Page>
  );
}
