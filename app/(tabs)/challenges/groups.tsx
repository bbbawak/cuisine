import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

export default function CommunityEntry() {
  const { chef } = useLocalSearchParams<{ chef?: string }>();
  return <Redirect href={{ pathname: '/challenges/feed', params: { lane: chef ? 'following' : 'groups', ...(chef ? { chef } : {}) } }} />;
}
