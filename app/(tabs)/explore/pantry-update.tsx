import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
// The pantry has one home; older links open it.
export default function PantryRedirect() { const params = useLocalSearchParams<Record<string, string>>(); return <Redirect href={{ pathname: '/profile/pantry', params }} />; }
