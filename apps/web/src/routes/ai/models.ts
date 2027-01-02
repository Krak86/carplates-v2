// The one list behind `/ai`: every AI / neural model the project runs and every feature that uses one.
// Adding, swapping or removing a model, or wiring a model into a feature, means editing this file and the `ai.*`
// strings (ua / ru / en). `models.test.ts` fails when a pinned model in the repo is missing here.

/** Where a model runs; the page groups the models by it, in this order. */
export const AI_PLACES = ['server', 'device', 'browser', 'cloud', 'offline'] as const
export type AiPlace = (typeof AI_PLACES)[number]

/** Features in page order. `to`: the page that shows the feature (none: it has no page of its own). */
export const AI_FEATURES = [
  { id: 'photoPlate', to: '/' },
  { id: 'arCamera', to: '/' },
  { id: 'photoVin', to: '/' },
  { id: 'photoCheck' },
  { id: 'modelGuess' },
  { id: 'faceBlur' },
  { id: 'faceCrop', to: '/fun-cards' },
  { id: 'photoBackground', to: '/fun-cards' },
  { id: 'voice', to: '/' },
  { id: 'assistant' },
  { id: 'search', to: '/' },
  { id: 'similar', to: '/cars' },
  { id: 'recallSearch' },
  { id: 'mcpSearch', to: '/mcp' },
  { id: 'translate' },
  { id: 'recallTranslations' },
  { id: 'hero3d', to: '/cars' },
  { id: 'recolor', to: '/cars' },
  { id: 'listen' },
  { id: 'pictures', to: '/read' }
] as const satisfies readonly { id: string; to?: string }[]

export type AiFeatureId = (typeof AI_FEATURES)[number]['id']

export type AiModel = {
  /** Key of `ai.model.<id>` and the anchor `#model-<id>`. */
  id: string
  /** Proper noun, not translated. */
  name: string
  place: AiPlace
  url?: string
  license?: string
  /** The engine that runs it. */
  runtime?: string
  features: readonly AiFeatureId[]
  /** How the repo pins this model (repo id, file name, model id): what `models.test.ts` looks for. */
  pins?: readonly string[]
}

export const AI_MODELS: readonly AiModel[] = [
  {
    id: 'e5',
    name: 'multilingual-e5-small',
    place: 'server',
    url: 'https://huggingface.co/intfloat/multilingual-e5-small',
    license: 'MIT',
    runtime: 'transformers.js, pgvector',
    features: ['search', 'assistant', 'similar', 'recallSearch', 'mcpSearch'],
    pins: ['Xenova/multilingual-e5-small']
  },
  {
    id: 'plateDetector',
    name: 'YOLOv9-t license plate detector',
    place: 'server',
    url: 'https://github.com/ankandrew/open-image-models',
    license: 'MIT',
    runtime: 'ONNX Runtime',
    features: ['photoPlate'],
    pins: ['yolo-v9-t-384-license-plate-end2end']
  },
  {
    id: 'plateOcr',
    name: 'CCT-XS plate OCR (fast-plate-ocr)',
    place: 'server',
    url: 'https://github.com/ankandrew/fast-alpr',
    license: 'MIT',
    runtime: 'ONNX Runtime',
    features: ['photoPlate'],
    pins: ['cct-xs-v2-global-model']
  },
  {
    id: 'textOcr',
    name: 'PP-OCR (RapidOCR)',
    place: 'server',
    url: 'https://github.com/RapidAI/RapidOCR',
    license: 'Apache-2.0',
    runtime: 'ONNX Runtime',
    features: ['photoVin'],
    pins: ['rapidocr-onnxruntime']
  },
  {
    id: 'yolox',
    name: 'YOLOX-nano',
    place: 'server',
    url: 'https://github.com/Megvii-BaseDetection/YOLOX',
    license: 'Apache-2.0',
    runtime: 'ONNX Runtime',
    features: ['photoCheck'],
    pins: ['yolox_nano.onnx']
  },
  {
    id: 'siglip2',
    name: 'SigLIP 2 base',
    place: 'server',
    url: 'https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX',
    license: 'Apache-2.0',
    runtime: 'ONNX Runtime',
    features: ['modelGuess'],
    pins: ['onnx-community/siglip2-base-patch16-224-ONNX', 'siglip2_vision_int8.onnx']
  },
  {
    id: 'clip',
    name: 'CLIP ViT-B/32',
    place: 'server',
    url: 'https://huggingface.co/Xenova/clip-vit-base-patch32',
    license: 'MIT',
    runtime: 'ONNX Runtime',
    features: ['modelGuess'],
    pins: ['Xenova/clip-vit-base-patch32', 'clip_vision_int8.onnx']
  },
  {
    id: 'yunetServer',
    name: 'YuNet',
    place: 'server',
    url: 'https://github.com/opencv/opencv_zoo',
    license: 'MIT',
    runtime: 'OpenCV',
    features: ['faceBlur'],
    pins: ['face_detection_yunet_2023mar.onnx']
  },
  {
    id: 'asr',
    name: 'TinyASR (en / ru / uk)',
    place: 'server',
    url: 'https://huggingface.co/TelegramMessenger/TinyASR',
    license: 'Apache-2.0',
    runtime: 'tinyasr (Rust)',
    features: ['voice'],
    pins: ['en-ru-uk.tzf.gz']
  },
  {
    id: 'silero',
    name: 'Silero VAD',
    place: 'server',
    url: 'https://github.com/snakers4/silero-vad',
    license: 'MIT',
    runtime: 'tinyasr (Rust)',
    features: ['voice'],
    pins: ['silero_vad.onnx.gz']
  },
  {
    id: 'gemma',
    name: 'Google Gemma 4 E2B',
    place: 'server',
    url: 'https://ai.google.dev/gemma',
    runtime: 'llama.cpp',
    features: ['assistant'],
    pins: ['gemma-4-E2B_q4_0-it.gguf']
  },
  {
    id: 'opusMt',
    name: 'Helsinki-NLP OPUS-MT',
    place: 'device',
    url: 'https://huggingface.co/Helsinki-NLP',
    license: 'CC BY 4.0',
    runtime: 'transformers.js',
    features: ['translate'],
    pins: ['Xenova/opus-mt-']
  },
  {
    id: 'depth',
    name: 'Depth Anything V2 Small',
    place: 'device',
    url: 'https://github.com/DepthAnything/Depth-Anything-V2',
    license: 'Apache-2.0',
    runtime: 'transformers.js, WebGPU / WASM',
    features: ['hero3d'],
    pins: ['onnx-community/depth-anything-v2-small']
  },
  {
    id: 'plateDetectorWeb',
    name: 'YOLOv9-t license plate detector',
    place: 'device',
    url: 'https://github.com/ankandrew/open-image-models',
    license: 'MIT',
    runtime: 'ONNX Runtime Web',
    features: ['arCamera'],
    pins: ['plate-detector.onnx']
  },
  {
    id: 'yunetWeb',
    name: 'YuNet',
    place: 'device',
    url: 'https://github.com/opencv/opencv_zoo',
    license: 'MIT',
    runtime: 'ONNX Runtime Web',
    features: ['faceCrop'],
    pins: ['face-detection-yunet-2023mar.onnx']
  },
  {
    id: 'modnet',
    name: 'MODNet',
    place: 'device',
    url: 'https://github.com/ZHKKKe/MODNet',
    license: 'Apache-2.0',
    runtime: 'ONNX Runtime Web',
    features: ['photoBackground'],
    pins: ['Xenova/modnet', 'modnet-q8.onnx']
  },
  {
    id: 'chromeTranslator',
    name: 'Chrome / Edge Translator API',
    place: 'browser',
    features: ['translate']
  },
  {
    id: 'voices',
    name: 'Web Speech (speechSynthesis)',
    place: 'browser',
    features: ['listen']
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    place: 'cloud',
    url: 'https://ai.google.dev',
    features: ['assistant'],
    pins: ['gemini-3.5-flash-lite']
  },
  {
    id: 'plateRecognizer',
    name: 'Plate Recognizer',
    place: 'cloud',
    url: 'https://platerecognizer.com',
    features: []
  },
  {
    id: 'nllb',
    name: 'Meta NLLB-200 (distilled 600M)',
    place: 'offline',
    url: 'https://huggingface.co/facebook/nllb-200-distilled-600M',
    features: ['recallTranslations'],
    pins: ['Xenova/nllb-200-distilled-600M']
  },
  {
    id: 'segformer',
    name: 'SegFormer B0 (ADE20K)',
    place: 'offline',
    url: 'https://huggingface.co/Xenova/segformer-b0-finetuned-ade-512-512',
    runtime: 'transformers.js',
    features: ['recolor'],
    pins: ['Xenova/segformer-b0-finetuned-ade-512-512']
  },
  {
    id: 'fooocus',
    name: 'Fooocus (Stable Diffusion XL)',
    place: 'offline',
    url: 'https://github.com/lllyasviel/Fooocus',
    features: ['pictures']
  }
]

export const modelsOfFeature = (feature: AiFeatureId): AiModel[] => AI_MODELS.filter(m => m.features.includes(feature))

export const modelsOfPlace = (place: AiPlace): AiModel[] => AI_MODELS.filter(m => m.place === place)
