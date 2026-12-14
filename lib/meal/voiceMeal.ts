const ERROR_MESSAGES: Record<string, string> = {
  "not-allowed": "Allow microphone and speech access in Settings to speak your meal.",
  "no-speech": "Didn't catch any speech. Tap the mic and speak closely.",
  "speech-timeout": "Didn't catch any speech. Tap the mic and speak closely.",
  network: "Voice recognition couldn't reach the service. Check your connection or type it.",
  "language-not-supported": "Voice input isn't supported for this language on your phone.",
  unavailable: "Speech recognition isn't available on this phone.",
  "service-not-allowed": "Speech recognition isn't available on this phone.",
};

/** Picks an English BCP-47 speech locale (India-first default, preserving English regional tags). */
export function speechLocaleFor(systemTag?: string): string {
  const cleanTag = systemTag?.trim();
  if (cleanTag) {
    const base = cleanTag.split(/[-_]/)[0]?.toLowerCase();
    if (base === "en" && cleanTag.includes("-")) return cleanTag;
  }
  return "en-IN";
}

/** Joins dictated text onto whatever the user had already typed. */
export function mergeSpeechTranscript(prefix: string, spoken: string): string {
  const clean = spoken.trim();
  if (!clean) return prefix;
  if (!prefix.trim()) return clean;
  return /[\s,]$/.test(prefix) ? `${prefix}${clean}` : `${prefix} ${clean}`;
}

/** Maps a speech recognition error code to its user-facing English message. */
export function voiceErrorMessage(code: string): string {
  return ERROR_MESSAGES[code] ?? "Couldn't finish voice input. Try again or type it.";
}
