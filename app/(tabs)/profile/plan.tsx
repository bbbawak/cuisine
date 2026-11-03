import { Redirect } from 'expo-router';
import React from 'react';

// Planning lives in the Plan tab now; old links land there.
export default function PlanScreen() {
  return <Redirect href="/home/meal-plan" />;
}
