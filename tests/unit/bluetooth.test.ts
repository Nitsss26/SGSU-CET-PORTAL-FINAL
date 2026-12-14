import { describe, expect, it } from "vitest";
import { bluetoothAudioNames, isBluetoothAudio } from "@/lib/exam/bluetooth";

describe("Bluetooth audio detection", () => {
  it("recognises common Bluetooth earphones and headsets", () => {
    for (const n of ["AirPods Pro", "Headset (boAt Rockerz 450)", "Hands-Free AG Audio", "Galaxy Buds2", "WH-1000XM4", "JBL Tune 510BT", "Bluetooth Headphones", "OnePlus Buds Z2", "Noise Buds VS104", "Realme Buds Wireless 3", "Pixel Buds"]) expect(isBluetoothAudio(n), n).toBe(true);
  });
  it("allows wired earphones and built-in devices", () => {
    for (const n of ["Microphone Array (Realtek(R) Audio)", "Headphones (Realtek(R) Audio)", "Speakers (Realtek(R) Audio)", "USB Audio Device", "MacBook Air Microphone", "External Microphone", "Default", "", "Fake Default Audio Input"]) expect(isBluetoothAudio(n), n).toBe(false);
  });
  it("lists each Bluetooth device once (input and output, default copies removed)", () => {
    expect(
      bluetoothAudioNames([
        { kind: "audioinput", label: "Default - AirPods Pro" },
        { kind: "audioinput", label: "AirPods Pro" },
        { kind: "audiooutput", label: "AirPods Pro" },
        { kind: "audioinput", label: "MacBook Air Microphone" },
        { kind: "videoinput", label: "FaceTime HD Camera" },
      ]),
    ).toEqual(["AirPods Pro"]);
  });
});
