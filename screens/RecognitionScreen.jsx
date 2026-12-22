import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING, BORDER_RADIUS } from '../constants/Theme';
import { X, Volume2, Settings, SwitchCamera } from 'lucide-react-native';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';
import * as Speech from 'expo-speech';
import DetectionEngine from '../components/DetectionEngine';

const { width } = Dimensions.get('window');

export default function RecognitionScreen({ onBack }) {
  const [recognizedText, setRecognizedText] = useState('Waiting for gesture...');
  const [isProcessing, setIsProcessing] = useState(false);
  const [confidence, setConfidence] = useState(0);
  const detectionRef = useRef(null);

  const handleSpeak = () => {
    if (recognizedText && recognizedText !== 'Waiting for gesture...' && recognizedText !== 'None') {
      Speech.speak(recognizedText);
    }
  };

  const handleGestureDetected = (gesture, handIdx, conf) => {
    if (gesture && gesture !== 'CLEAR_HUD' && gesture !== 'None') {
      const formatted = gesture.toUpperCase().replace(/_/g, ' ');
      setRecognizedText(formatted);
      setConfidence(conf || 0.95);
      setIsProcessing(false);
      Speech.stop();
      Speech.speak(formatted);
    } else if (gesture === 'CLEAR_HUD') {
      setIsProcessing(false);
    }
  };

  const handleSwitchCamera = () => {
    detectionRef.current?.switchCamera();
  };

  return (
    <View style={styles.container}>
      <DetectionEngine
        ref={detectionRef}
        onGestureDetected={handleGestureDetected}
      />

      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.iconButton} onPress={onBack}>
            <X size={24} color="white" />
          </TouchableOpacity>
          <View style={styles.statusBadge}>
            <View style={[styles.statusDot, { backgroundColor: COLORS.success }]} />
            <Text style={styles.statusText}>Live Detection</Text>
          </View>
          <TouchableOpacity style={styles.iconButton} onPress={handleSwitchCamera}>
            <SwitchCamera size={24} color="white" />
          </TouchableOpacity>
        </View>

        {/* Target Guide */}
        <View style={styles.guideContainer} pointerEvents="none">
          <View style={styles.guideCornerTopLeft} />
          <View style={styles.guideCornerTopRight} />
          <View style={styles.guideCornerBottomLeft} />
          <View style={styles.guideCornerBottomRight} />
        </View>

        {/* Results Area */}
        <Animated.View entering={FadeInUp.delay(200)} style={styles.resultsContainer}>
          <View style={styles.resultsHeader}>
            <Text style={styles.resultsTitle}>Recognition Result</Text>
            {confidence > 0 && (
              <Text style={styles.confidenceText}>{(confidence * 100).toFixed(1)}% match</Text>
            )}
          </View>
          
          <View style={styles.resultBox}>
            <Text style={styles.recognizedText}>{recognizedText}</Text>
            <View style={styles.resultActions}>
              <TouchableOpacity style={styles.actionButton} onPress={handleSpeak}>
                <Volume2 size={20} color={COLORS.primary} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.hintContainer}>
            <Text style={styles.hintText}>Show any of the 14 ISL signs. Unrecognized signs automatically stay silent.</Text>
          </View>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'black',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justify: 'space-between',
    zIndex: 10,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: SPACING.xs,
  },
  statusText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  guideContainer: {
    alignSelf: 'center',
    width: width * 0.7,
    height: width * 0.7,
    position: 'relative',
    marginTop: 40,
  },
  guideCornerTopLeft: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 40,
    height: 40,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderColor: COLORS.primary,
    borderTopLeftRadius: 20,
  },
  guideCornerTopRight: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 40,
    height: 40,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderColor: COLORS.primary,
    borderTopRightRadius: 20,
  },
  guideCornerBottomLeft: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 40,
    height: 40,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderColor: COLORS.primary,
    borderBottomLeftRadius: 20,
  },
  guideCornerBottomRight: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 40,
    height: 40,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderColor: COLORS.primary,
    borderBottomRightRadius: 20,
  },
  resultsContainer: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.xl,
    padding: SPACING.lg,
    borderRadius: BORDER_RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  resultsTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  confidenceText: {
    fontSize: 12,
    color: COLORS.success,
    fontWeight: 'bold',
  },
  resultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.background,
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    marginBottom: SPACING.md,
  },
  recognizedText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
    flex: 1,
  },
  resultActions: {
    flexDirection: 'row',
  },
  actionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  hintContainer: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: SPACING.sm,
  },
  hintText: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    fontStyle: 'italic',
  },
});
