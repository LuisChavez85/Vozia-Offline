import { VOICE_OPTIONS, type VoiceId } from '../types';

export function parseRetryDelaySeconds(message: string): number {
  const fullMatch = message.match(
    /retry in\s*(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i
  );
  if (!fullMatch) return 60;
  const hours = fullMatch[1] ? Number(fullMatch[1]) : 0;
  const mins = fullMatch[2] ? Number(fullMatch[2]) : 0;
  const secs = fullMatch[3] ? Math.ceil(Number(fullMatch[3])) : 0;
  const total = hours * 3600 + mins * 60 + secs;
  return total > 0 ? total : 60;
}

export function formatCooldownLabel(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} min`;
  const hours = Math.floor(seconds / 3600);
  const mins = Math.ceil((seconds % 3600) / 60);
  return mins > 0 && mins < 60 ? `${hours} h ${mins} min` : `${hours} h`;
}

export function getVoiceLabel(voiceId: VoiceId): string {
  return VOICE_OPTIONS.find((v) => v.id === voiceId)?.name ?? 'Clara';
}
