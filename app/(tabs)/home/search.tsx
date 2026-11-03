import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
// Search lives in Explore; older links keep their query.
export default function SearchRedirect() { const params = useLocalSearchParams<Record<string, string>>(); return <Redirect href={{ pathname: '/explore', params }} />; }
