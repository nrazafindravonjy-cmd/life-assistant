export const ExpoSpeechRecognitionModule = {
  requestPermissionsAsync: async () => ({ granted: false }),
  start: (_o: unknown) => { alert('Voice input works on the phone only.'); },
  stop: () => {},
};
export const useSpeechRecognitionEvent = (_e: string, _cb: (...a: any[]) => void) => {};
