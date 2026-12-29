/** 設定裡可以選的模型，由便宜排到貴。都支援 generateContent、JSON 格式和 low 思考等級。 */
export const MODELS = [
  { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', hint: '最便宜' },
  { id: 'gemini-helium', name: 'Gemini 4 Helium', hint: '預設，新而且快' },
  { id: 'gemini-4-neon', name: 'Gemini 4 Neon', hint: '更聰明，限付費金鑰' },
  { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', hint: '最貴，限付費金鑰' },
];

export const DEFAULT_MODEL = 'gemini-helium';
