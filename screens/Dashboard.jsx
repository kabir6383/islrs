import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Animated, Platform, Modal, useWindowDimensions,
  ScrollView, Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../constants/Theme';
import {
  Power, AlertTriangle, SwitchCamera, Mic, Activity,
  Trash2, EyeOff, MessageSquare, Hand, CheckCircle2,
} from 'lucide-react-native';
import { Audio } from 'expo-av';
import * as Speech from 'expo-speech';
import Voice from '@react-native-community/voice';
import axios from 'axios';
import DetectionEngine from '../components/DetectionEngine';
import VideoPlayerGrid from '../components/VideoPlayerGrid';

const API_URL = 'http://localhost:5000/api';

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────
function PulseDot({ active, color }) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    if (active) {
      Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(scale,   { toValue: 1.5, duration: 700, easing: Easing.out(Easing.ease), useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 0,   duration: 700, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(scale,   { toValue: 1, duration: 0, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 0.6, duration: 0, useNativeDriver: true }),
          ]),
        ])
      ).start();
    } else {
      scale.setValue(1);
      opacity.setValue(active ? 0.6 : 0);
    }
  }, [active]);

  return (
    <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{
        position: 'absolute', width: 10, height: 10, borderRadius: 5,
        backgroundColor: color || COLORS.success,
        transform: [{ scale }], opacity,
      }} />
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color || COLORS.success }} />
    </View>
  );
}

function StatusPill({ isActive, isDetecting }) {
  const label = !isActive ? 'OFFLINE' : isDetecting ? 'DETECTING' : 'READY';
  const color = !isActive ? COLORS.textMuted : isDetecting ? COLORS.cyan : COLORS.success;
  return (
    <View style={[statusStyles.pill, { borderColor: color + '50' }]}>
      <PulseDot active={isDetecting && isActive} color={color} />
      <Text style={[statusStyles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

const statusStyles = StyleSheet.create({
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 5,
    borderRadius: 20, borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  pillText: { fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
});

function RecognizedSign({ word, visible }) {
  const anim = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    if (visible && word) {
      anim.setValue(0); scale.setValue(0.85);
      Animated.parallel([
        Animated.spring(anim,  { toValue: 1, useNativeDriver: true, tension: 120, friction: 8 }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, tension: 120, friction: 8 }),
      ]).start();
    } else {
      Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start();
    }
  }, [word, visible]);

  return (
    <Animated.View style={[recognStyles.wrap, { opacity: anim, transform: [{ scale }] }]}>
      <View style={recognStyles.badge}>
        <CheckCircle2 size={14} color={COLORS.cyan} />
        <Text style={recognStyles.label}>RECOGNIZED</Text>
      </View>
      <Text style={recognStyles.sign} numberOfLines={1} adjustsFontSizeToFit>
        {(word || '').toUpperCase()}
      </Text>
    </Animated.View>
  );
}

const recognStyles = StyleSheet.create({
  wrap: {
    position: 'absolute', bottom: 60, left: 16, right: 16,
    alignItems: 'center', zIndex: 100,
  },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: COLORS.cyanGlow,
    borderWidth: 1, borderColor: COLORS.cyan + '60',
    paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 20, marginBottom: 6,
  },
  label: { color: COLORS.cyan, fontSize: 9, fontWeight: '800', letterSpacing: 2 },
  sign: {
    color: '#fff', fontSize: 44, fontWeight: '900',
    letterSpacing: 3, textAlign: 'center',
    textShadowColor: COLORS.cyan, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 20,
  },
});

function HistoryBubble({ msg }) {
  const isSigner = msg.sender === 'SIGNER';
  return (
    <View style={[hStyles.bubble, isSigner ? hStyles.signer : hStyles.speaker]}>
      <View style={hStyles.topRow}>
        <View style={[hStyles.dot, { backgroundColor: isSigner ? COLORS.primary : COLORS.highlight }]} />
        <Text style={hStyles.meta}>{msg.sender} · {msg.timestamp}</Text>
      </View>
      <Text style={[hStyles.text, { color: isSigner ? '#fff' : COLORS.highlight }]}>
        {msg.text}
      </Text>
    </View>
  );
}

const hStyles = StyleSheet.create({
  bubble: {
    maxWidth: '95%', padding: 12, borderRadius: 16,
    backgroundColor: 'rgba(15,22,40,0.8)', borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)', marginBottom: 10,
    alignSelf: 'flex-start',
  },
  signer: { borderLeftWidth: 3, borderLeftColor: COLORS.primary },
  speaker: { borderLeftWidth: 3, borderLeftColor: COLORS.highlight },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  meta: { color: COLORS.textMuted, fontSize: 9, letterSpacing: 1, textTransform: 'uppercase' },
  text: { fontSize: 15, fontWeight: '700', letterSpacing: 0.5 },
});

// ─────────────────────────────────────────────────────────────────────────────
// Main Dashboard
// ─────────────────────────────────────────────────────────────────────────────
export default function Dashboard({ onSystemMessage, systemLog }) {
  const [isSOSActive, setIsSOSActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSignActive, setIsSignActive] = useState(true);
  const [isHistoryVisible, setIsHistoryVisible] = useState(true);
  const [voiceCaptions, setVoiceCaptions] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [translationWords, setTranslationWords] = useState([]);
  const [persistentTranslationWords, setPersistentTranslationWords] = useState([]);
  const [currentSentence, setCurrentSentence] = useState([]);
  const [activeCaption, setActiveCaption] = useState('');
  const [lastSign, setLastSign] = useState('');
  const [isDetecting, setIsDetecting] = useState(false);

  const detectionRef = useRef(null);
  const sosOpacity = useRef(new Animated.Value(0)).current;
  const chatScrollRef = useRef(null);
  const sentenceTimer = useRef(null);
  const detectTimer = useRef(null);
  const timerRef = useRef(null);
  const processedWords = useRef(new Set());
  const lastSpokenWord = useRef('');
  const soundObject = useRef(new Audio.Sound());

  const { width: windowWidth } = useWindowDimensions();
  const isMobile = Platform.OS === 'android' || windowWidth < 768;

  // ── History load ────────────────────────────────────────────────────────────
  useEffect(() => { fetchHistory(); }, []);

  const fetchHistory = async () => {
    try {
      const res = await axios.get(`${API_URL}/history`);
      setChatMessages(res.data.map(item => ({
        id: item._id,
        text: item.text.toUpperCase(),
        sender: item.sender,
        timestamp: new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      })));
    } catch (e) {}
  };

  const saveToHistory = async (text, sender) => {
    try { await axios.post(`${API_URL}/history`, { text, sender }); } catch (e) {}
  };

  // ── SOS ─────────────────────────────────────────────────────────────────────
  useEffect(() => {
    soundObject.current.loadAsync(
      { uri: 'https://assets.mixkit.co/active_storage/sfx/995/995-preview.mp3' },
      { shouldPlay: false, isLooping: true, volume: 1.0 }
    ).catch(() => {});
    return () => { soundObject.current.unloadAsync(); };
  }, []);

  useEffect(() => {
    if (isSOSActive) {
      soundObject.current.replayAsync().catch(() => {});
      Animated.loop(Animated.sequence([
        Animated.timing(sosOpacity, { toValue: 0.45, duration: 400, useNativeDriver: false }),
        Animated.timing(sosOpacity, { toValue: 0,    duration: 400, useNativeDriver: false }),
      ])).start();
    } else {
      soundObject.current.stopAsync().catch(() => {});
      sosOpacity.setValue(0);
    }
  }, [isSOSActive]);

  const KNOWN_DICTIONARY_SIGNS = [
    'how are you', 'good', 'morning', 'agree', 'from', 'specific', 'you'
  ];

  const webSpeechRecognitionRef = useRef(null);

  const speakText = (text) => {
    if (!text) return;
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        window.speechSynthesis.speak(utterance);
      } else {
        Speech.stop();
        Speech.speak(text, { rate: 1.0, pitch: 1.0 });
      }
    } catch (e) {
      console.log('TTS Error', e);
    }
  };

  const processVoiceText = (rawText) => {
    if (!rawText || typeof rawText !== 'string') return;
    const lowerText = rawText.toLowerCase().trim();
    if (!lowerText) return;

    setVoiceCaptions(lowerText);
    const datasetSigns = detectionRef.current?.getModelClasses() || [];
    const availableSigns = Array.from(new Set([...datasetSigns, ...KNOWN_DICTIONARY_SIGNS]))
      .filter(s => s && s.toUpperCase() !== 'NONE');

    // Sort phrases longer first so multi-word signs (e.g. "how are you") match before single words
    availableSigns.sort((a, b) => b.length - a.length);

    let matchedAny = false;
    availableSigns.forEach(sign => {
      const signLower = sign.toLowerCase();
      if (lowerText.includes(signLower)) {
        updateTranslationWords(sign);
        matchedAny = true;
      }
    });

    addChatMessage(rawText.toUpperCase(), 'SPEAKER');
  };

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onstart = () => setIsListening(true);
        recognition.onresult = (event) => {
          let transcript = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            transcript += event.results[i][0].transcript;
          }
          if (transcript) {
            setVoiceCaptions(transcript.toLowerCase());
            if (event.results[0].isFinal) {
              processVoiceText(transcript);
            }
          }
        };
        recognition.onend = () => setIsListening(false);
        recognition.onerror = () => setIsListening(false);

        webSpeechRecognitionRef.current = recognition;
      }
    } else if (Platform.OS !== 'web') {
      Voice.onSpeechStart = () => setIsListening(true);
      Voice.onSpeechEnd = () => setIsListening(false);
      Voice.onSpeechError = () => {
        setIsListening(false);
        setVoiceCaptions('Error listening...');
      };
      Voice.onSpeechResults = (e) => {
        if (e.value && e.value.length > 0) {
          processVoiceText(e.value[0]);
        }
      };
      Voice.onSpeechPartialResults = (e) => {
        if (e.value && e.value.length > 0) {
          setVoiceCaptions(e.value[0].toLowerCase());
        }
      };

      return () => {
        Voice.destroy().then(Voice.removeAllListeners);
      };
    }
  }, []);

  // ── Voice Toggle ─────────────────────────────────────────────────────────────
  const toggleListening = async () => {
    if (isListening) {
      if (Platform.OS === 'web') {
        if (webSpeechRecognitionRef.current) {
          try { webSpeechRecognitionRef.current.stop(); } catch (e) {}
        } else {
          detectionRef.current?.stopVoice();
        }
      } else {
        try { await Voice.stop(); } catch (e) {}
      }
      setIsListening(false);
    } else {
      processedWords.current.clear();
      setVoiceCaptions('Listening...');
      setIsListening(true);

      if (Platform.OS === 'web') {
        if (webSpeechRecognitionRef.current) {
          try { webSpeechRecognitionRef.current.start(); } catch (e) {
            detectionRef.current?.startVoice();
          }
        } else {
          detectionRef.current?.startVoice();
        }
      } else {
        try {
          await Voice.start('en-US');
        } catch (e) {
          setIsListening(false);
          setVoiceCaptions('Voice failed to start');
        }
      }

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(async () => {
        if (Platform.OS === 'web') {
          if (webSpeechRecognitionRef.current) {
            try { webSpeechRecognitionRef.current.stop(); } catch (e) {}
          } else {
            detectionRef.current?.stopVoice();
          }
        } else {
          try { await Voice.stop(); } catch (e) {}
        }
        setIsListening(false);
      }, 5000);
    }
  };

  // ── Chat ─────────────────────────────────────────────────────────────────────
  const addChatMessage = (text, sender) => {
    setChatMessages(prev => {
      const formatted = text.toUpperCase();
      if (prev.length > 0 && prev[0].text === formatted && prev[0].sender === sender) return prev;
      const msg = {
        id: Math.random().toString(36).substr(2, 9),
        text: formatted, sender,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      saveToHistory(text, sender);
      return [msg, ...prev].slice(0, 30);
    });
  };

  const clearHistory = () => {
    setChatMessages([]); setTranslationWords([]); setPersistentTranslationWords([]); setCurrentSentence([]);
    setActiveCaption(''); setVoiceCaptions(''); processedWords.current.clear();
  };

  const clearSignTimer = useRef(null);
  const updateTranslationWords = (word) => {
    if (!word) return;
    const cleanWord = word.toLowerCase().trim();
    setPersistentTranslationWords(prev => Array.from(new Set([...prev, cleanWord])).slice(-20));
    setTranslationWords(prev => {
      const next = Array.from(new Set([...prev, cleanWord])).slice(-10);
      if (clearSignTimer.current) clearTimeout(clearSignTimer.current);
      clearSignTimer.current = setTimeout(() => setTranslationWords([]), 12000);
      return next;
    });
  };

  const lastGestureTimeRef = useRef(0);

  // ── Gesture ──────────────────────────────────────────────────────────────────
  const onGesture = (gesture, index, confidence, probs) => {
    if (typeof gesture === 'object') {
      if (gesture.type === 'VOICE_RESULT') {
        processVoiceText(gesture.value);
      } else if (gesture.type === 'VOICE_STATUS') {
        setIsListening(gesture.value === 'LISTENING');
      }
      return;
    }

    if (gesture === 'GESTURE_END') {
      if (sentenceTimer.current) { clearTimeout(sentenceTimer.current); processSentence(); }
      return;
    }

    if (gesture === 'CLEAR_HUD') { setIsDetecting(false); return; }
    if (!isSignActive) return;

    const datasetSigns = detectionRef.current?.getModelClasses() || [];
    const allAvailableSigns = Array.from(new Set([...datasetSigns, ...KNOWN_DICTIONARY_SIGNS]));
    const isKnownSign = allAvailableSigns.includes(gesture.toLowerCase()) || datasetSigns.includes(gesture);

    if (!isKnownSign || gesture === 'None' || gesture === 'NONE') return;

    // Prevent transient transition glitches from rapidly switching gestures
    const now = Date.now();
    if (now - lastGestureTimeRef.current < 800 && lastSpokenWord.current !== gesture) {
      return;
    }
    lastGestureTimeRef.current = now;

    if (onSystemMessage) {
      onSystemMessage({ nativeEvent: { data: JSON.stringify({ type: 'GESTURE', value: gesture }) } });
    }

    // Show detecting state
    setIsDetecting(true);
    setLastSign(gesture);
    if (detectTimer.current) clearTimeout(detectTimer.current);
    detectTimer.current = setTimeout(() => setIsDetecting(false), 2500);

    if (gesture !== lastSpokenWord.current) {
      lastSpokenWord.current = gesture;
      speakText(gesture);
    }

    setCurrentSentence(prev => {
      if (typeof gesture !== 'string') return prev;
      if (prev.length > 0 && prev[prev.length - 1] === gesture) return prev;
      const next = [...prev, gesture];
      updateTranslationWords(gesture);
      if (sentenceTimer.current) clearTimeout(sentenceTimer.current);
      sentenceTimer.current = setTimeout(() => processSentence(next), 2500);
      return next;
    });
  };

  const processSentence = (targetNext) => {
    if (sentenceTimer.current) { clearTimeout(sentenceTimer.current); sentenceTimer.current = null; }
    setCurrentSentence(prev => {
      const s = targetNext || prev;
      if (s.length === 0) return [];
      const phrase = s.join(' ');
      addChatMessage(phrase, 'SIGNER');
      setTranslationWords(p => Array.from(new Set([...p, ...s])).slice(-10));
      setActiveCaption(phrase);
      speakText(phrase);
      return [];
    });
  };

  const toggleMasterPower = () => {
    const next = !isSignActive;
    setIsSignActive(next);
    detectionRef.current?.setCameraActive(next);
    if (!next) { setIsDetecting(false); setLastSign(''); }
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* SOS overlay */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: COLORS.accent, opacity: sosOpacity, zIndex: 999 }]} pointerEvents="none" />

      {/* SOS Modal */}
      <Modal visible={isSOSActive} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.sosCard}>
            <View style={styles.sosIconRing}>
              <AlertTriangle size={36} color="#fff" />
            </View>
            <Text style={styles.sosTitle}>EMERGENCY ALERT</Text>
            <Text style={styles.sosSub}>SOS signal is active</Text>
            <TouchableOpacity style={styles.sosDismiss} onPress={() => setIsSOSActive(false)}>
              <Text style={styles.sosDismissText}>STOP ALARM</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Top Bar ── */}
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          <TouchableOpacity
            style={[styles.powerBtn, !isSignActive && styles.powerBtnOff]}
            onPress={toggleMasterPower}
            activeOpacity={0.8}
          >
            <Power size={18} color="#fff" />
          </TouchableOpacity>
          <View>
            <Text style={styles.brand}>ISLRS</Text>
            <Text style={styles.brandSub}>Sign Language Recognition</Text>
          </View>
        </View>

        <View style={styles.topCenter}>
          <StatusPill isActive={isSignActive} isDetecting={isDetecting} />
        </View>

        <View style={styles.topRight}>
          <TouchableOpacity style={styles.sosBtn} onPress={() => setIsSOSActive(true)} activeOpacity={0.8}>
            <AlertTriangle size={13} color="#fff" />
            <Text style={styles.sosBtnText}>SOS</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Main Content ── */}
      <View style={[styles.content, isMobile && styles.contentMobile]}>

        {/* Camera Panel */}
        <View style={[styles.cameraPanel, isMobile && styles.cameraPanelMobile]}>
          <View style={[styles.cameraFrame, isDetecting && styles.cameraFrameActive]}>
            <DetectionEngine
              ref={detectionRef}
              onGestureDetected={onGesture}
              onSystemMessage={onSystemMessage}
            />

            {/* Recognized sign overlay */}
            <RecognizedSign word={lastSign} visible={isDetecting} />

            {/* Live sentence strip */}
            {isSignActive && currentSentence.length > 0 && (
              <View style={styles.sentenceStrip}>
                <Text style={styles.sentenceText}>{currentSentence.join(' · ').toUpperCase()}</Text>
              </View>
            )}

            {/* Voice caption */}
            {isListening && voiceCaptions ? (
              <View style={styles.voiceStrip}>
                <Mic size={11} color={COLORS.success} />
                <Text style={styles.voiceText}>{voiceCaptions}</Text>
              </View>
            ) : null}

            {/* Camera switch */}
            {isSignActive && (
              <TouchableOpacity
                style={styles.switchBtn}
                onPress={() => detectionRef.current?.switchCamera()}
              >
                <SwitchCamera size={18} color="#fff" />
              </TouchableOpacity>
            )}

            {/* Offline overlay */}
            {!isSignActive && (
              <View style={styles.offlineOverlay}>
                <Hand size={32} color="rgba(255,255,255,0.15)" />
                <Text style={styles.offlineText}>SYSTEM OFFLINE</Text>
                <Text style={styles.offlineSub}>Tap the power button to resume</Text>
              </View>
            )}
          </View>
        </View>

        {/* Right column (desktop) / Bottom panels (mobile) */}
        <View style={[styles.rightCol, isMobile && styles.rightColMobile]}>

          {/* Video grid */}
          <View style={styles.videoPanel}>
            <View style={styles.panelHeader}>
              <View style={[styles.panelDot, { backgroundColor: COLORS.primary }]} />
              <Text style={styles.panelTitle}>SIGN DICTIONARY</Text>
            </View>
            <View style={styles.videoContent}>
              <VideoPlayerGrid 
                words={translationWords} 
                persistentWords={persistentTranslationWords}
                onClearHistory={() => setPersistentTranslationWords([])}
              />
            </View>
            {/* Mic button */}
            <TouchableOpacity
              style={[styles.micBtn, isListening && styles.micBtnActive]}
              onPress={toggleListening}
              activeOpacity={0.8}
            >
              {isListening
                ? <Activity size={18} color="#fff" />
                : <Mic size={18} color="#fff" />}
              <Text style={styles.micBtnText}>{isListening ? 'STOP' : 'VOICE'}</Text>
            </TouchableOpacity>
          </View>

          {/* History */}
          {isHistoryVisible ? (
            <View style={styles.historyPanel}>
              <View style={styles.panelHeader}>
                <View style={[styles.panelDot, { backgroundColor: COLORS.highlight }]} />
                <Text style={styles.panelTitle}>HISTORY</Text>
                <View style={styles.historyActions}>
                  <TouchableOpacity onPress={clearHistory} style={styles.iconBtn}>
                    <Trash2 size={13} color={COLORS.textMuted} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setIsHistoryVisible(false)} style={styles.iconBtn}>
                    <EyeOff size={13} color={COLORS.textMuted} />
                  </TouchableOpacity>
                </View>
              </View>

              <ScrollView
                ref={chatScrollRef}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.historyScroll}
              >
                {/* Live bubble */}
                {currentSentence.length > 0 && (
                  <View style={[hStyles.bubble, hStyles.signer, { borderColor: COLORS.cyan + '60', borderLeftColor: COLORS.cyan }]}>
                    <View style={hStyles.topRow}>
                      <Activity size={8} color={COLORS.cyan} />
                      <Text style={[hStyles.meta, { color: COLORS.cyan }]}>LIVE</Text>
                    </View>
                    <Text style={[hStyles.text, { color: COLORS.cyan }]}>
                      {currentSentence.join(' · ').toUpperCase()}
                    </Text>
                  </View>
                )}
                {chatMessages.map(msg => <HistoryBubble key={msg.id} msg={msg} />)}
              </ScrollView>
            </View>
          ) : (
            <TouchableOpacity style={styles.showHistoryBtn} onPress={() => setIsHistoryVisible(true)}>
              <MessageSquare size={14} color={COLORS.textSub} />
              <Text style={styles.showHistoryText}>SHOW HISTORY</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },

  // ── Top bar ──
  topBar: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    backgroundColor: 'rgba(6,9,18,0.95)',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 },
  topCenter: { flex: 1, alignItems: 'center' },
  topRight: { flex: 1, alignItems: 'flex-end' },
  powerBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: COLORS.primary,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: COLORS.primary, shadowOpacity: 0.6, shadowRadius: 12, elevation: 6,
  },
  powerBtnOff: { backgroundColor: '#1e293b', shadowOpacity: 0 },
  brand: { color: '#fff', fontSize: 20, fontWeight: '900', letterSpacing: 2 },
  brandSub: { color: COLORS.textMuted, fontSize: 9, fontWeight: '600', letterSpacing: 1, marginTop: 1 },
  sosBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    shadowColor: COLORS.accent, shadowOpacity: 0.5, shadowRadius: 10, elevation: 4,
  },
  sosBtnText: { color: '#fff', fontWeight: '800', fontSize: 11, letterSpacing: 1 },

  // ── Layout ──
  content: { flex: 1, flexDirection: 'row', padding: 12, gap: 12 },
  contentMobile: { flexDirection: 'column' },

  // ── Camera ──
  cameraPanel: { flex: 3, borderRadius: 20, overflow: 'hidden' },
  cameraPanelMobile: { flex: 2 },
  cameraFrame: {
    flex: 1,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  cameraFrameActive: {
    borderColor: COLORS.cyan,
    shadowColor: COLORS.cyan, shadowOpacity: 0.5, shadowRadius: 20, elevation: 10,
  },

  // ── Caption overlays ──
  sentenceStrip: {
    position: 'absolute', bottom: 16, left: 16, right: 16, zIndex: 50,
    backgroundColor: 'rgba(6,9,18,0.85)',
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 8,
    borderWidth: 1, borderColor: COLORS.border, alignItems: 'center',
  },
  sentenceText: {
    color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: 2,
  },
  voiceStrip: {
    position: 'absolute', top: 14, left: 14, right: 14, zIndex: 50,
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.successGlow,
    borderWidth: 1, borderColor: COLORS.success + '60',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7,
  },
  voiceText: { color: '#fff', fontSize: 12, fontWeight: '600', flex: 1 },

  // ── Camera controls ──
  switchBtn: {
    position: 'absolute', top: 14, right: 14, zIndex: 50,
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center', alignItems: 'center',
  },
  offlineOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center', alignItems: 'center', gap: 8,
  },
  offlineText: { color: 'rgba(255,255,255,0.4)', fontSize: 12, fontWeight: '800', letterSpacing: 3 },
  offlineSub: { color: 'rgba(255,255,255,0.2)', fontSize: 10, letterSpacing: 1 },

  // ── Right column ──
  rightCol: { flex: 2, gap: 12 },
  rightColMobile: { flex: 1 },

  // ── Panel shared ──
  panelHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: COLORS.borderLight,
  },
  panelDot: { width: 6, height: 6, borderRadius: 3 },
  panelTitle: { flex: 1, color: COLORS.textSub, fontSize: 9, fontWeight: '800', letterSpacing: 2 },

  // ── Video panel ──
  videoPanel: {
    flex: 1.2,
    backgroundColor: COLORS.bgPanel,
    borderRadius: 18, overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.border,
  },
  videoContent: { flex: 1 },
  micBtn: {
    margin: 10, height: 40, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1, borderColor: COLORS.borderLight,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  micBtnActive: { backgroundColor: COLORS.successGlow, borderColor: COLORS.success + '80' },
  micBtnText: { color: COLORS.textSub, fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },

  // ── History panel ──
  historyPanel: {
    flex: 1,
    backgroundColor: COLORS.bgPanel,
    borderRadius: 18, overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.border,
  },
  historyActions: { flexDirection: 'row', gap: 2 },
  iconBtn: { padding: 8 },
  historyScroll: { padding: 12, paddingBottom: 24 },
  showHistoryBtn: {
    height: 44, borderRadius: 14,
    backgroundColor: COLORS.bgPanel,
    borderWidth: 1, borderColor: COLORS.border,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginTop: 4,
  },
  showHistoryText: { color: COLORS.textSub, fontSize: 10, fontWeight: '700', letterSpacing: 1 },

  // ── SOS Modal ──
  modalBg: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center', alignItems: 'center',
  },
  sosCard: {
    width: 300, borderRadius: 28,
    backgroundColor: '#100816',
    borderWidth: 1.5, borderColor: COLORS.accent + '80',
    padding: 32, alignItems: 'center', gap: 10,
    shadowColor: COLORS.accent, shadowOpacity: 0.5, shadowRadius: 30, elevation: 20,
  },
  sosIconRing: {
    width: 70, height: 70, borderRadius: 35,
    backgroundColor: COLORS.accent,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: COLORS.accent, shadowOpacity: 0.8, shadowRadius: 20, elevation: 10,
    marginBottom: 8,
  },
  sosTitle: { color: '#fff', fontSize: 22, fontWeight: '900', letterSpacing: 3 },
  sosSub: { color: COLORS.textMuted, fontSize: 12, letterSpacing: 1 },
  sosDismiss: {
    width: '100%', height: 50, marginTop: 16,
    backgroundColor: COLORS.accent, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: COLORS.accent, shadowOpacity: 0.4, shadowRadius: 10, elevation: 5,
  },
  sosDismissText: { color: '#fff', fontWeight: '900', fontSize: 13, letterSpacing: 2 },
});
