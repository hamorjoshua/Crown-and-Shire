// Sound is a device preference. The realm and its simulation never depend on audio.
const preference = 'crown-and-shire-sound';
let enabled = false;
let audio;

try {
  enabled = localStorage.getItem(preference) === 'on';
} catch {
  // Preferences can still be changed for this session.
}

export const soundEnabled = () => enabled;

export function setSound(value) {
  enabled = value;
  try {
    localStorage.setItem(preference, value ? 'on' : 'off');
  } catch {
    // Storage may be unavailable on this device.
  }
}

export async function courtSound(kind) {
  if (!enabled) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio ??= new Audio();
    if (audio.state !== 'running') await audio.resume();
    if (!enabled || document.hidden) return;
    const stamp = kind === 'seal';
    const tone = audio.createOscillator();
    const level = audio.createGain();
    const start = audio.currentTime;
    const end = start + (stamp ? 0.12 : 0.5);
    tone.type = stamp ? 'triangle' : 'sine';
    tone.frequency.setValueAtTime(stamp ? 170 : 494, start);
    if (stamp) tone.frequency.exponentialRampToValueAtTime(48, end);
    level.gain.setValueAtTime(0.0001, start);
    level.gain.exponentialRampToValueAtTime(stamp ? 0.16 : 0.065, start + 0.009);
    level.gain.exponentialRampToValueAtTime(0.0001, end);
    tone.connect(level).connect(audio.destination);
    tone.start(start);
    tone.stop(end);
  } catch {
    // A device can decline audio playback.
  }
}
