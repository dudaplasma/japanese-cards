// Uses the Japanese voice built into the phone.
const synth = globalThis.speechSynthesis;
let current; // iOS can drop an utterance that nothing refers to
export const japaneseVoice = () => synth?.getVoices().find(v => /^ja/i.test(v.lang)) || null;
export function speak(text) {
  if (!synth || !text) return false;
  synth.cancel();
  current = new SpeechSynthesisUtterance(text);
  current.lang = 'ja-JP';
  current.rate = 0.85;
  const v = japaneseVoice();
  // iOS sometimes hides the voice from this list but still speaks when only the language is set.
  if (v) current.voice = v;
  synth.speak(current);
  return true;
}
export const stop = () => synth?.cancel();
