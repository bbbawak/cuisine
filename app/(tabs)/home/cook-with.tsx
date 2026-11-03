import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
// Today's cooking now opens on Home; a meal handed over from Plan keeps its selection.
export default function CookRedirect() { const params = useLocalSearchParams<Record<string, string>>(); return <Redirect href={{ pathname: '/home', params }} />; }
