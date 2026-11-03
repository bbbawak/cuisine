import React, { useRef, useState, useEffect } from 'react';
import { View, StyleSheet, Animated, Easing, Text, TouchableOpacity, Dimensions } from 'react-native';
import { COLORS, SIZES, SHADOWS, SPACING } from '../../utils/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import ConfettiCannon from 'react-native-confetti-cannon';

const { width } = Dimensions.get('window');
const WHEEL_SIZE = width * 0.85;
const ARROW_SIZE = 30;

interface SpinWheelProps {
  segments: string[];
  colors?: string[];
  onFinished: (winner: string) => void;
}

const SpinWheel: React.FC<SpinWheelProps> = ({
  segments,
  colors = [
    COLORS.primary,
    COLORS.secondary,
    COLORS.tertiary,
    '#A0E7E5',
    '#FFAEBC',
    '#B4F8C8',
    '#FBE7C6',
  ],
  onFinished,
}) => {
  const spinAnim = useRef(new Animated.Value(0)).current;
  const [winner, setWinner] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [confetti, setConfetti] = useState(false);
  
  const numSegments = segments.length;
  
  // Calculate the angle for each segment
  const anglePerSegment = 360 / numSegments;
  
  const spinWheel = () => {
    if (spinning) return;
    
    setSpinning(true);
    setWinner(null);
    
    // Reset animation
    spinAnim.setValue(0);
    
    // Random number of complete rotations (3-5)
    const rotations = Math.floor(Math.random() * 3) + 3;
    
    // Random winning segment (degrees)
    const randomDegree = Math.floor(Math.random() * 360);
    
    // Total degrees to spin (complete rotations + random segment)
    const spinTo = 360 * rotations + randomDegree;
    
    // Start the spinning animation
    Animated.timing(spinAnim, {
      toValue: spinTo,
      duration: 3000,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      // Calculate which segment was landed on
      const normalizedDegree = randomDegree % 360;
      const winningSegmentIndex = Math.floor(normalizedDegree / anglePerSegment);
      const winningSegment = segments[winningSegmentIndex];
      
      setWinner(winningSegment);
      setSpinning(false);
      setConfetti(true);
      
      // Pass the winner to the parent component
      onFinished(winningSegment);
    });
  };
  
  // Interpolate the animation value to rotate the wheel
  const rotate = spinAnim.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '360deg'],
  });
  
  // Reset confetti after it fires
  useEffect(() => {
    if (confetti) {
      setTimeout(() => {
        setConfetti(false);
      }, 2000);
    }
  }, [confetti]);
  
  return (
    <View style={styles.container}>
      {winner && (
        <View style={styles.winnerContainer}>
          <Text style={styles.winnerText}>You got:</Text>
          <Text style={styles.winnerValue}>{winner}</Text>
        </View>
      )}
      
      <View style={styles.wheelContainer}>
        {/* The wheel */}
        <Animated.View
          style={[
            styles.wheel,
            {
              transform: [{ rotate }],
            },
          ]}
        >
          {segments.map((segment, index) => {
            const startAngle = index * anglePerSegment;
            const endAngle = (index + 1) * anglePerSegment;
            const colorIndex = index % colors.length;
            
            return (
              <View 
                key={index} 
                style={[
                  styles.segment,
                  {
                    backgroundColor: colors[colorIndex],
                    transform: [
                      { rotate: `${startAngle}deg` },
                    ],
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    {
                      transform: [
                        { rotate: `${anglePerSegment / 2}deg` },
                      ],
                    },
                  ]}
                  numberOfLines={1}
                >
                  {segment}
                </Text>
              </View>
            );
          })}
        </Animated.View>
        
        {/* The center button */}
        <TouchableOpacity
          style={styles.button}
          onPress={spinWheel}
          disabled={spinning}
        >
          <Text style={styles.buttonText}>SPIN</Text>
        </TouchableOpacity>
        
        {/* The pointer/arrow */}
        <View style={styles.arrowContainer}>
          <Ionicons name="caret-down" size={ARROW_SIZE} color={COLORS.primary} />
        </View>
      </View>
      
      {/* Confetti when winner is determined */}
      {confetti && (() => {
        try {
          return (
            <ConfettiCannon
              count={100}
              origin={{ x: width/2, y: 0 }}
              fallSpeed={2500}
              explosionSpeed={300}
              fadeOut
            />
          );
        } catch (e) {
          console.error('Crash prevented: ConfettiCannon', e);
          return null;
        }
      })()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.m,
  },
  winnerContainer: {
    marginBottom: SPACING.l,
    alignItems: 'center',
  },
  winnerText: {
    fontSize: SIZES.body2,
    color: COLORS.text.secondary,
    marginBottom: 4,
  },
  winnerValue: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.primary,
    textAlign: 'center',
  },
  wheelContainer: {
    width: WHEEL_SIZE,
    height: WHEEL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  wheel: {
    width: WHEEL_SIZE,
    height: WHEEL_SIZE,
    borderRadius: WHEEL_SIZE / 2,
    backgroundColor: COLORS.white,
    ...SHADOWS.large,
    overflow: 'hidden',
    position: 'relative',
  },
  segment: {
    position: 'absolute',
    width: WHEEL_SIZE / 2,
    height: WHEEL_SIZE / 2,
    left: WHEEL_SIZE / 2,
    top: 0,
    transformOrigin: 'bottom left',
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    paddingTop: 30,
    paddingLeft: 20,
    overflow: 'hidden',
  },
  segmentText: {
    fontSize: SIZES.body3,
    fontWeight: 'bold',
    color: COLORS.white,
    maxWidth: WHEEL_SIZE / 2 - 30,
  },
  button: {
    position: 'absolute',
    width: WHEEL_SIZE / 5,
    height: WHEEL_SIZE / 5,
    borderRadius: WHEEL_SIZE / 10,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.medium,
    zIndex: 2,
  },
  buttonText: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  arrowContainer: {
    position: 'absolute',
    top: -ARROW_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
});

export default SpinWheel; 