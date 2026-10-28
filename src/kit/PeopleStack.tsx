import React from 'react';
import { View } from 'react-native';
import { Icon } from '@/kit/Icon';

export function PeopleStack({
  color,
  ring,
  fill,
  size = 22,
}: {
  color: string;
  ring: string;
  fill: string;
  size?: number;
}) {
  const overlap = Math.round(size * 0.55);
  return (
    <View style={{ width: size + overlap * 2, height: size }}>
      {[0, 1, 2].map((index) => (
        <View
          key={index}
          style={{
            position: 'absolute',
            left: index * overlap,
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: fill,
            borderWidth: 2,
            borderColor: ring,
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 3 - index,
          }}
        >
          <Icon name="user" size={Math.round(size * 0.62)} color={color} strokeWidth={2.2} />
        </View>
      ))}
    </View>
  );
}
