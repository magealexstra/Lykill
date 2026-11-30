/**
 * The QMK key catalog: media and system keys.
 *
 * QMK `keycodes_0.0.1_basic.hjson` (`media`, `system`) and `keycodes_0.0.5_basic.hjson`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { defineKeys } from './qmk.keys.define';
import type { QmkKey } from './qmk.types';

const SYSTEM = defineKeys('media', [
  ['KC_SYSTEM_POWER', 'KC_PWR', 'Power', 'System Power', 'Powers down the computer.'],
  ['KC_SYSTEM_SLEEP', 'KC_SLEP', 'Sleep', 'System Sleep', 'Puts the computer to sleep.'],
  ['KC_SYSTEM_WAKE', 'KC_WAKE', 'Wake', 'System Wake', 'Wakes the computer.'],
]);

const MEDIA = defineKeys('media', [
  ['KC_AUDIO_MUTE', 'KC_MUTE', 'Mute', 'Mute', 'Mutes the audio output.'],
  ['KC_AUDIO_VOL_UP', 'KC_VOLU', 'Vol+', 'Volume Up', 'Raises the audio volume.'],
  ['KC_AUDIO_VOL_DOWN', 'KC_VOLD', 'Vol-', 'Volume Down', 'Lowers the audio volume.'],
  ['KC_MEDIA_NEXT_TRACK', 'KC_MNXT', 'Next', 'Next Track', 'Skips to the next track.'],
  ['KC_MEDIA_PREV_TRACK', 'KC_MPRV', 'Prev', 'Previous Track', 'Returns to the previous track.'],
  ['KC_MEDIA_STOP', 'KC_MSTP', 'Stop', 'Media Stop', 'Stops playback.'],
  ['KC_MEDIA_PLAY_PAUSE', 'KC_MPLY', 'Play', 'Play/Pause', 'Plays or pauses playback.'],
  ['KC_MEDIA_SELECT', 'KC_MSEL', 'Media', 'Media Select', 'Opens the media player.'],
  ['KC_MEDIA_EJECT', 'KC_EJCT', 'Eject', 'Eject', 'Ejects the disc.'],
  ['KC_MAIL', '', 'Mail', 'Mail', 'Opens the mail application.'],
  ['KC_CALCULATOR', 'KC_CALC', 'Calc', 'Calculator', 'Opens the calculator.'],
  ['KC_MY_COMPUTER', 'KC_MYCM', 'MyPC', 'My Computer', 'Opens the file manager.'],
  ['KC_WWW_SEARCH', 'KC_WSCH', 'Search', 'WWW Search', 'Browser search.'],
  ['KC_WWW_HOME', 'KC_WHOM', 'WWW', 'WWW Home', 'Browser home page.'],
  ['KC_WWW_BACK', 'KC_WBAK', 'Back', 'WWW Back', 'Browser back.'],
  ['KC_WWW_FORWARD', 'KC_WFWD', 'Fwd', 'WWW Forward', 'Browser forward.'],
  ['KC_WWW_STOP', 'KC_WSTP', 'WStop', 'WWW Stop', 'Browser stop loading.'],
  ['KC_WWW_REFRESH', 'KC_WREF', 'Refresh', 'WWW Refresh', 'Browser refresh.'],
  ['KC_WWW_FAVORITES', 'KC_WFAV', 'Fav', 'WWW Favorites', 'Browser favorites.'],
  ['KC_MEDIA_FAST_FORWARD', 'KC_MFFD', 'FF', 'Fast Forward', 'Fast forwards playback.'],
  ['KC_MEDIA_REWIND', 'KC_MRWD', 'Rew', 'Rewind', 'Rewinds playback.'],
  ['KC_BRIGHTNESS_UP', 'KC_BRIU', 'Bri+', 'Brightness Up', 'Raises the screen brightness.'],
  ['KC_BRIGHTNESS_DOWN', 'KC_BRID', 'Bri-', 'Brightness Down', 'Lowers the screen brightness.'],
  ['KC_CONTROL_PANEL', 'KC_CPNL', 'CtlPnl', 'Control Panel', 'Opens the control panel (Windows).'],
  ['KC_ASSISTANT', 'KC_ASST', 'Asst', 'Assistant', 'Opens the assistant (macOS).'],
  ['KC_MISSION_CONTROL', 'KC_MCTL', 'MCtl', 'Mission Control', 'Opens Mission Control (macOS).'],
  ['KC_LAUNCHPAD', 'KC_LPAD', 'Lpad', 'Launchpad', 'Opens Launchpad (macOS).'],
]);

export const QMK_MEDIA_KEYS: readonly QmkKey[] = [...MEDIA, ...SYSTEM];
