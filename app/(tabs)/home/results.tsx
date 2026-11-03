import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
// One place to cook from what you have: older entry points open it with their ingredients.
export default function CookWithWhatYouHave() { const params = useLocalSearchParams<Record<string, string>>(); return <Redirect href={{ pathname: '/home/ingredients-discovery', params }} />; }
