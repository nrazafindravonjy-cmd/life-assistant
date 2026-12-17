export type LlamaContext = { completion: (...a: any[]) => Promise<{ text: string }>; stopCompletion: () => Promise<void>; release: () => Promise<void> };
export const initLlama = async (_o: unknown): Promise<LlamaContext> => { throw new Error('The on-device AI runs on the phone only.'); };
