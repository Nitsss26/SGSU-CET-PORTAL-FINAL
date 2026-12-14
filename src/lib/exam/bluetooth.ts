/**
 * Bluetooth audio detection from the device names the browser reports (available after microphone
 * permission). Wired earphones are allowed. A device whose name gives no hint cannot be detected.
 */
const BLUETOOTH_HINTS = [
  /bluetooth/i,
  /\bbt\b/i,
  /hands-?free/i,
  /\bwireless\b/i,
  /air\s?pods/i,
  /\bearbuds?\b/i,
  /\bbuds\b/i,
  /galaxy buds/i,
  /pixel buds/i,
  /\bboat\b|rockerz|airdopes/i,
  /\bnoise (buds|shots|air)/i,
  /\bboult\b/i,
  /\bjbl\b/i,
  /\bbose\b/i,
  /\bbeats\b/i,
  /\bjabra\b/i,
  /skullcandy/i,
  /\bwh-\d|\bwf-\d/i, // Sony WH-1000XM…, WF-…
  /oneplus (buds|bullets)|realme (buds|techlife)|redmi (buds|airdots)|mi true wireless/i,
  /\bheadset\b.*\(.*\)/i, // "Headset (xyz)" as Windows names Bluetooth headsets
];
const WIRED_HINTS = [/\busb\b/i, /\bwired\b/i, /3\.5\s?mm/i, /headphones? \(realtek/i, /realtek/i, /line in/i];

export interface AudioDeviceLike {
  kind: string;
  label: string;
  deviceId?: string;
}

export function isBluetoothAudio(label: string) {
  if (!label) return false;
  if (WIRED_HINTS.some((r) => r.test(label)) && !/bluetooth/i.test(label)) return false;
  return BLUETOOTH_HINTS.some((r) => r.test(label));
}

/** Names of Bluetooth audio devices (microphones or speakers / earphones) currently connected. */
export function bluetoothAudioNames(devices: AudioDeviceLike[]) {
  const names = devices
    .filter((d) => (d.kind === "audioinput" || d.kind === "audiooutput") && isBluetoothAudio(d.label))
    .map((d) => d.label.replace(/^(Default|Communications) - /i, "").trim());
  return [...new Set(names)];
}

export async function connectedBluetoothAudio(): Promise<string[]> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return [];
  try {
    return bluetoothAudioNames(await navigator.mediaDevices.enumerateDevices());
  } catch {
    return [];
  }
}
