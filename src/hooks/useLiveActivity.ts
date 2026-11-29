import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import * as LiveActivity from 'expo-live-activity';
import { requireOptionalNativeModule } from 'expo';
import type { ConvState } from '../voice/conversation';
import { liveActivityText } from '../voice/liveActivity';

/** Patched into expo-live-activity (patches/): ends every activity, including orphans from earlier launches. */
const endAll = () => {
  try { requireOptionalNativeModule<{ endAllActivities(): void }>('ExpoLiveActivity')?.endAllActivities(); } catch { /* not available */ }
};

const CONFIG: LiveActivity.LiveActivityConfig = {
  backgroundColor: '#141A17',
  titleColor: '#F2EFE6',
  subtitleColor: '#9AA59F',
  deepLinkUrl: '/Log',
};

/** Mirrors the voice conversation on the lock screen and Dynamic Island. Live Activities off or unsupported → does nothing. */
export const useLiveActivity = (state: ConvState, symbol: string) => {
  const id = useRef<string | null>(null);
  const text = liveActivityText(state, symbol);
  const key = text ? `${text.title}|${text.subtitle}` : '';

  useEffect(() => {
    if (Platform.OS !== 'ios' || !text) return;
    try {
      if (state.phase === 'review') {
        endAll();
        id.current = null;
      } else if (id.current) {
        LiveActivity.updateActivity(id.current, text);
      } else {
        endAll(); // only ever one: clear anything left over before starting
        id.current = LiveActivity.startActivity(text, CONFIG) ?? null;
      }
    } catch (e) {
      console.warn('[LiveActivity] unavailable:', e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, state.phase]);

  // Leaving the screen mid-conversation ends the activity.
  useEffect(() => () => { if (id.current) endAll(); }, []);
};
