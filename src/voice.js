// Browser speech-to-text. The browser does the listening (Chrome sends the audio to Google, Safari to Apple).
const Rec = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const voiceSupported = () => !!Rec;

/** Starts listening. Returns stop(). onText gets live words; onDone gets the final sentence ("" if nothing was heard). */
export function listen({ lang, onText, onDone, onError }) {
  const r = new Rec();
  r.lang = lang;
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  let text = "";
  let failed = false;
  r.onresult = (e) => {
    text = Array.from(e.results).map((x) => x[0].transcript).join(" ").replace(/\s+/g, " ").trim();
    onText(text);
  };
  r.onerror = (e) => {
    if (e.error === "aborted") return;
    failed = true;
    onError(e.error);
  };
  r.onend = () => onDone(failed ? null : text);
  r.start();
  return () => r.stop();
}
