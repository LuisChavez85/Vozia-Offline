import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export interface PiperVoiceConfig {
  id: string;
  name: string;
  gender: 'female' | 'male';
  accent: string;
  quality: 'alta' | 'media';
  geminiFallback: 'Kore' | 'Zephyr' | 'Puck' | 'Fenrir';
  modelFile: string;
  modelUrl: string;
  configUrl: string;
  speakerId?: number;
}

const HF_BASE = 'https://huggingface.co';

export const PIPER_VOICES: Record<string, PiperVoiceConfig> = {
  // === 7 VOCES FEMENINAS ===
  Kore: {
    id: 'Kore',
    name: 'Clara',
    gender: 'female',
    accent: 'México',
    quality: 'alta',
    geminiFallback: 'Kore',
    modelFile: 'es_MX-claude-high.onnx',
    modelUrl: `${HF_BASE}/rhasspy/piper-voices/resolve/main/es/es_MX/claude/high/es_MX-claude-high.onnx`,
    configUrl: `${HF_BASE}/rhasspy/piper-voices/resolve/main/es/es_MX/claude/high/es_MX-claude-high.onnx.json`,
  },
  Zephyr: {
    id: 'Zephyr',
    name: 'Sofía',
    gender: 'female',
    accent: 'Argentina',
    quality: 'alta',
    geminiFallback: 'Zephyr',
    modelFile: 'es_AR-daniela-high.onnx',
    modelUrl: `${HF_BASE}/rhasspy/piper-voices/resolve/main/es/es_AR/daniela/high/es_AR-daniela-high.onnx`,
    configUrl: `${HF_BASE}/rhasspy/piper-voices/resolve/main/es/es_AR/daniela/high/es_AR-daniela-high.onnx.json`,
  },
  Lucia: {
    id: 'Lucia',
    name: 'Lucía',
    gender: 'female',
    accent: 'España',
    quality: 'media',
    geminiFallback: 'Zephyr',
    modelFile: 'dii_es-ES.onnx',
    modelUrl: `${HF_BASE}/OpenVoiceOS/phoonnx_es-ES_dii_espeak/resolve/main/dii_es-ES.onnx`,
    configUrl: `${HF_BASE}/OpenVoiceOS/phoonnx_es-ES_dii_espeak/resolve/main/dii_es-ES.piper.json`,
  },
  Elena: {
    id: 'Elena',
    name: 'Elena',
    gender: 'female',
    accent: 'España',
    quality: 'media',
    geminiFallback: 'Kore',
    modelFile: 'es_ES-sharvard-medium.onnx',
    modelUrl: `${HF_BASE}/rhasspy/piper-voices/resolve/main/es/es_ES/sharvard/medium/es_ES-sharvard-medium.onnx`,
    configUrl: `${HF_BASE}/rhasspy/piper-voices/resolve/main/es/es_ES/sharvard/medium/es_ES-sharvard-medium.onnx.json`,
    speakerId: 1,
  },
  Valentina: {
    id: 'Valentina',
    name: 'Valentina',
    gender: 'female',
    accent: 'Argentina',
    quality: 'media',
    geminiFallback: 'Kore',
    modelFile: 'es_AR-julia.onnx',
    modelUrl: `${HF_BASE}/PabloLXX/piper-voice-es-ar-Julia-piper/resolve/main/es_Julia.onnx`,
    configUrl: `${HF_BASE}/PabloLXX/piper-voice-es-ar-Julia-piper/resolve/main/es_Julia.onnx.json`,
  },
  Camila: {
    id: 'Camila',
    name: 'Camila',
    gender: 'female',
    accent: 'Colombia',
    quality: 'media',
    geminiFallback: 'Zephyr',
    modelFile: 'dii_es-CO.onnx',
    modelUrl: `${HF_BASE}/OpenVoiceOS/phoonnx_es-CO_dii_espeak/resolve/main/dii_es-CO.onnx`,
    configUrl: `${HF_BASE}/OpenVoiceOS/phoonnx_es-CO_dii_espeak/resolve/main/dii_es-CO.piper.json`,
  },
  Mariana: {
    id: 'Mariana',
    name: 'Mariana',
    gender: 'female',
    accent: 'México',
    quality: 'alta',
    geminiFallback: 'Kore',
    modelFile: 'es_MX-laura-high.onnx',
    modelUrl: `${HF_BASE}/HirCoir/Piper-TTS-Laura/resolve/main/es_MX-laura-high.onnx`,
    configUrl: `${HF_BASE}/HirCoir/Piper-TTS-Laura/resolve/main/es_MX-laura-high.onnx.json`,
  },

  // === 7 VOCES MASCULINAS ===
  Puck: {
    id: 'Puck',
    name: 'Diego',
    gender: 'male',
    accent: 'España',
    quality: 'media',
    geminiFallback: 'Puck',
    modelFile: 'es_ES-davefx-medium.onnx',
    modelUrl: `${HF_BASE}/rhasspy/piper-voices/resolve/main/es/es_ES/davefx/medium/es_ES-davefx-medium.onnx`,
    configUrl: `${HF_BASE}/rhasspy/piper-voices/resolve/main/es/es_ES/davefx/medium/es_ES-davefx-medium.onnx.json`,
  },
  Fenrir: {
    id: 'Fenrir',
    name: 'Tomás',
    gender: 'male',
    accent: 'España',
    quality: 'media',
    geminiFallback: 'Fenrir',
    modelFile: 'es_ES-sharvard-medium.onnx',
    modelUrl: `${HF_BASE}/rhasspy/piper-voices/resolve/main/es/es_ES/sharvard/medium/es_ES-sharvard-medium.onnx`,
    configUrl: `${HF_BASE}/rhasspy/piper-voices/resolve/main/es/es_ES/sharvard/medium/es_ES-sharvard-medium.onnx.json`,
    speakerId: 0,
  },
  Victor: {
    id: 'Victor',
    name: 'Víctor',
    gender: 'male',
    accent: 'España',
    quality: 'media',
    geminiFallback: 'Fenrir',
    modelFile: 'es_ES-victor-medium.onnx',
    modelUrl: `${HF_BASE}/Dancenteno/piper-es-victor/resolve/main/es_ES-victor-mejor_mos-medium.onnx`,
    configUrl: `${HF_BASE}/Dancenteno/piper-es-victor/resolve/main/es_ES-victor-mejor_mos-medium.onnx.json`,
  },
  Alvaro: {
    id: 'Alvaro',
    name: 'Álvaro',
    gender: 'male',
    accent: 'España',
    quality: 'alta',
    geminiFallback: 'Puck',
    modelFile: 'es_ES-carlfm-high.onnx',
    modelUrl: `${HF_BASE}/friyin/vits-piper-es_ES-carlfm-high/resolve/main/es_ES-carlfm-high.onnx`,
    configUrl: `${HF_BASE}/friyin/vits-piper-es_ES-carlfm-high/resolve/main/es_ES-carlfm-high.onnx.json`,
  },
  Nicolas: {
    id: 'Nicolas',
    name: 'Nicolás',
    gender: 'male',
    accent: 'Colombia',
    quality: 'media',
    geminiFallback: 'Fenrir',
    modelFile: 'miro_es-CO.onnx',
    modelUrl: `${HF_BASE}/OpenVoiceOS/phoonnx_es-CO_miro_espeak/resolve/main/miro_es-CO.onnx`,
    configUrl: `${HF_BASE}/OpenVoiceOS/phoonnx_es-CO_miro_espeak/resolve/main/miro_es-CO.piper.json`,
  },
  Emilio: {
    id: 'Emilio',
    name: 'Emilio',
    gender: 'male',
    accent: 'México',
    quality: 'media',
    geminiFallback: 'Puck',
    modelFile: 'es_MX-adolfo.onnx',
    modelUrl: `${HF_BASE}/PabloLXX/piper-voice-es-Adolfo-piper/resolve/main/es_MX_Adolfo.onnx`,
    configUrl: `${HF_BASE}/PabloLXX/piper-voice-es-Adolfo-piper/resolve/main/es_MX_Adolfo.onnx.json`,
  },
  Gabriel: {
    id: 'Gabriel',
    name: 'Gabriel',
    gender: 'male',
    accent: 'España',
    quality: 'media',
    geminiFallback: 'Fenrir',
    modelFile: 'miro_es-ES.onnx',
    modelUrl: `${HF_BASE}/OpenVoiceOS/pipertts_es-ES_miro/resolve/main/miro_es-ES.onnx`,
    configUrl: `${HF_BASE}/OpenVoiceOS/pipertts_es-ES_miro/resolve/main/miro_es-ES.onnx.json`,
  },
};

export const ALLOWED_PIPER_VOICE_IDS = new Set(Object.keys(PIPER_VOICES));

export function resolveGeminiVoice(voiceId: string): 'Kore' | 'Zephyr' | 'Puck' | 'Fenrir' {
  return PIPER_VOICES[voiceId]?.geminiFallback ?? 'Kore';
}

const PIPER_BASE_DIR = path.join(os.tmpdir(), 'folio-piper');
const PIPER_BIN_DIR = path.join(PIPER_BASE_DIR, 'piper');
const PIPER_BIN = path.join(PIPER_BIN_DIR, 'piper');
const PIPER_MODELS_DIR = path.join(PIPER_BASE_DIR, 'models');
const PIPER_RELEASE_URL =
  'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz';

// Expressive prosody tuning per narration style (noise_scale controls melody/emotion, noise_w controls cadence)
const STYLE_PROSODY: Record<string, { lengthScale: number; noiseScale: number; noiseW: number }> = {
  literaria: { lengthScale: 1.0, noiseScale: 0.68, noiseW: 0.82 },
  serena: { lengthScale: 1.09, noiseScale: 0.6, noiseW: 0.74 },
  expresiva: { lengthScale: 0.96, noiseScale: 0.78, noiseW: 0.9 },
};

let binaryEnsurePromise: Promise<void> | null = null;
const modelEnsurePromises = new Map<string, Promise<void>>();

async function downloadToFile(url: string, destPath: string): Promise<void> {
  const tmpPath = `${destPath}.${process.pid}.${Date.now()}.tmp`;
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`No se pudo descargar ${path.basename(destPath)} (HTTP ${res.status}).`);
  }
  const arrayBuffer = await res.arrayBuffer();
  fs.writeFileSync(tmpPath, Buffer.from(arrayBuffer));
  fs.renameSync(tmpPath, destPath);
}

function patchPhonemeConfigIfNeeded(jsonPath: string): void {
  const raw = fs.readFileSync(jsonPath, 'utf8');
  const parsed = JSON.parse(raw) as { phoneme_id_map?: Record<string, number[]> };
  if (!parsed.phoneme_id_map) return;

  let changed = false;
  for (const key of Object.keys(parsed.phoneme_id_map)) {
    // Older Piper C++ binary rejects multi-codepoint English diphthong keys unused in Spanish
    if ([...key].length !== 1) {
      delete parsed.phoneme_id_map[key];
      changed = true;
    }
  }
  if (changed) {
    fs.writeFileSync(jsonPath, JSON.stringify(parsed, null, 2));
  }
}

async function ensurePiperBinary(): Promise<void> {
  if (fs.existsSync(PIPER_BIN)) return;
  if (!binaryEnsurePromise) {
    binaryEnsurePromise = (async () => {
      fs.mkdirSync(PIPER_MODELS_DIR, { recursive: true });
      const tarPath = path.join(PIPER_BASE_DIR, 'piper.tar.gz');
      await downloadToFile(PIPER_RELEASE_URL, tarPath);
      await new Promise<void>((resolve, reject) => {
        const proc = spawn('tar', ['-xzf', tarPath, '-C', PIPER_BASE_DIR]);
        proc.on('error', reject);
        proc.on('close', (code) => {
          try {
            fs.rmSync(tarPath, { force: true });
          } catch {
            // Ignore cleanup failure
          }
          if (code === 0) resolve();
          else reject(new Error(`Error extrayendo motor Piper (código ${code}).`));
        });
      });
    })().finally(() => {
      binaryEnsurePromise = null;
    });
  }
  return binaryEnsurePromise;
}

async function ensureModel(voice: PiperVoiceConfig): Promise<{ onnxPath: string; jsonPath: string }> {
  const onnxPath = path.join(PIPER_MODELS_DIR, voice.modelFile);
  const jsonPath = `${onnxPath}.json`;

  if (!fs.existsSync(onnxPath) || !fs.existsSync(jsonPath)) {
    let pending = modelEnsurePromises.get(voice.modelFile);
    if (!pending) {
      pending = (async () => {
        fs.mkdirSync(PIPER_MODELS_DIR, { recursive: true });
        if (!fs.existsSync(onnxPath)) {
          await downloadToFile(voice.modelUrl, onnxPath);
        }
        if (!fs.existsSync(jsonPath)) {
          await downloadToFile(voice.configUrl, jsonPath);
        }
        patchPhonemeConfigIfNeeded(jsonPath);
      })().finally(() => {
        modelEnsurePromises.delete(voice.modelFile);
      });
      modelEnsurePromises.set(voice.modelFile, pending);
    }
    await pending;
  } else {
    try {
      patchPhonemeConfigIfNeeded(jsonPath);
    } catch {
      // Ignore read errors
    }
  }

  return { onnxPath, jsonPath };
}

export function getPiperVoicesStatus() {
  return Object.values(PIPER_VOICES).map((voice) => {
    const onnxPath = path.join(PIPER_MODELS_DIR, voice.modelFile);
    return {
      id: voice.id,
      name: voice.name,
      gender: voice.gender,
      accent: voice.accent,
      quality: voice.quality,
      installed: fs.existsSync(PIPER_BIN) && fs.existsSync(onnxPath),
    };
  });
}

export async function synthesizeWithPiper(
  text: string,
  voiceId: string,
  styleKey: string
): Promise<{ audioBase64: string; mimeType: string; voiceName: string; accent: string }> {
  const voice = PIPER_VOICES[voiceId] ?? PIPER_VOICES.Kore;
  await ensurePiperBinary();
  const { onnxPath } = await ensureModel(voice);

  const prosody = STYLE_PROSODY[styleKey] ?? STYLE_PROSODY.literaria;
  const tmpWav = path.join(
    os.tmpdir(),
    `folio-synth-${crypto.randomBytes(8).toString('hex')}.wav`
  );

  const args = [
    '-m',
    onnxPath,
    '-f',
    tmpWav,
    '--length-scale',
    String(prosody.lengthScale),
    '--noise-scale',
    String(prosody.noiseScale),
    '--noise-w',
    String(prosody.noiseW),
    '--quiet',
  ];
  if (typeof voice.speakerId === 'number') {
    args.push('-s', String(voice.speakerId));
  }

  try {
    await new Promise<void>((resolve, reject) => {
      const proc = spawn(PIPER_BIN, args, {
        env: {
          ...process.env,
          LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH
            ? `${PIPER_BIN_DIR}:${process.env.LD_LIBRARY_PATH}`
            : PIPER_BIN_DIR,
        },
        stdio: ['pipe', 'ignore', 'pipe'],
      });

      let stderr = '';
      const timer = setTimeout(() => {
        proc.kill('SIGKILL');
        reject(new Error('La voz neuronal local tardó demasiado en responder.'));
      }, 22000);

      proc.stderr.on('data', (chunk) => {
        stderr += String(chunk);
      });
      proc.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      proc.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error(stderr.trim() || `Piper salió con código ${code}.`));
      });

      proc.stdin.write(text, 'utf8');
      proc.stdin.end();
    });

    const buf = fs.readFileSync(tmpWav);
    if (buf.length <= 44) {
      throw new Error('La voz local generó un archivo de audio vacío.');
    }

    return {
      audioBase64: buf.toString('base64'),
      mimeType: 'audio/wav',
      voiceName: voice.name,
      accent: voice.accent,
    };
  } finally {
    try {
      fs.rmSync(tmpWav, { force: true });
    } catch {
      // Ignore cleanup failure
    }
  }
}
