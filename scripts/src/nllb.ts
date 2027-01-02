// NLLB-200, the offline translator of the recall and MOT texts: one place for its id and its pinned revision.
import { AutoModelForSeq2SeqLM, AutoTokenizer, env, TranslationPipeline } from '@huggingface/transformers'
import { join } from 'node:path'

export const NLLB_MODEL = 'Xenova/nllb-200-distilled-600M'
/** Hugging Face commit of the weights (`pnpm ai:check` compares it with upstream). */
export const NLLB_REVISION = '261c31d1a5732c67cdd16d80e8d6088507c7ccea'

/** fp16 on the GPU (`dml`), q8 on the CPU; downloaded once into `scripts/.cache/models`. */
export async function loadNllb(device: 'dml' | 'cpu'): Promise<TranslationPipeline> {
  env.cacheDir = join(import.meta.dirname, '..', '.cache', 'models')
  const revision = NLLB_REVISION
  // Not `pipeline()`: in transformers.js 4.3.2 it looks for the model's files on `main` whatever `revision` says.
  const [tokenizer, model] = await Promise.all([
    AutoTokenizer.from_pretrained(NLLB_MODEL, { revision }),
    AutoModelForSeq2SeqLM.from_pretrained(
      NLLB_MODEL,
      device === 'dml' ? { revision, device: 'dml', dtype: 'fp16' } : { revision, dtype: 'q8' }
    )
  ])
  return new TranslationPipeline({ task: 'translation', tokenizer, model })
}
