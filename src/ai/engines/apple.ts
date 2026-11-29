import { apple } from '@react-native-ai/apple';
import { generateText } from 'ai';
import { Platform } from 'react-native';
import { LanguageEngine } from '../engine';

/** Raw Foundation Models availability from iOS ('available', 'appleIntelligenceNotEnabled', ...). getModelInfo rejects on iOS < 26, reported as 'unsupportedOS'. */
export const appleAvailability = async (): Promise<string> => {
  if (Platform.OS !== 'ios') return 'notIos';
  try {
    return (await apple.getModelInfo()).availability;
  } catch {
    return 'unsupportedOS';
  }
};

/** Short user-facing explanation for each non-available state, shown in You → On-device AI. */
const REASONS: Record<string, string> = {
  deviceNotEligible: 'device not supported',
  appleIntelligenceNotEnabled: 'turn on Apple Intelligence in iOS Settings',
  modelNotReady: 'model still downloading, try later',
  systemNotReady: 'system not ready, try later',
  missingEntitlement: 'app missing entitlement',
  unsupportedOS: 'needs iOS 26 or later',
  notIos: 'iOS only',
  unknown: 'unavailable on this device',
};
export const appleReason = (availability: string) => REASONS[availability] ?? availability;

/** Apple Foundation Models engine (iOS 26+, Apple Intelligence on); ready only when availability is 'available'. */
export const appleEngine: LanguageEngine = {
  id: 'apple',
  isReady: async () => (await appleAvailability()) === 'available',
  generate: async (prompt, system) => (await generateText({ model: apple(), system, prompt })).text,
};
