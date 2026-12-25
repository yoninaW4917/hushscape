import { cook, type Recipe } from './recipes';

/** Synthesis runs here so the picture never stutters while a sound is made. */
export interface CookRequest {
  id: number;
  recipe: Recipe;
  seed: number;
  sampleRate: number;
}
export interface CookResponse {
  id: number;
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
}

const scope = self as unknown as {
  onmessage: (e: MessageEvent<CookRequest>) => void;
  postMessage(message: CookResponse, transfer: Transferable[]): void;
};

scope.onmessage = ({ data }) => {
  const [l, r] = cook(data.recipe, data.seed, data.sampleRate);
  const left = l as Float32Array<ArrayBuffer>;
  const right = r as Float32Array<ArrayBuffer>;
  scope.postMessage({ id: data.id, left, right }, [left.buffer, right.buffer]);
};
