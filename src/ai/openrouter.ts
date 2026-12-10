import type { ZodType, ZodTypeDef } from 'zod';
import { getEnv } from '../config/env.js';

export interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenRouterJsonRequest<T> {
  model?: string;
  messages: OpenRouterMessage[];
  schema: ZodType<T, ZodTypeDef, unknown>;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

interface OpenRouterApiResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
    code?: number | string;
  };
}

function extractJsonString(rawContent: string): string {
  const trimmed = rawContent.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

const TEXT_MODEL_FALLBACKS = [
  'google/gemini-3.5-flash-lite',
  'google/gemini-3.8-flash',
  'google/gemini-3.1-flash-lite',
  'openrouter/auto',
] as const;

let activeTextModelOverride: string | null = null;

function isModelUnavailableError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('http 404') ||
    msg.includes('http 410') ||
    msg.includes('no longer available') ||
    msg.includes('no provider serves') ||
    msg.includes('no endpoints found') ||
    msg.includes('deprecated') ||
    msg.includes('model not found') ||
    msg.includes('is not a valid model')
  );
}

async function requestSingleOpenRouterJson<T>(
  model: string,
  request: OpenRouterJsonRequest<T>
): Promise<T> {
  const env = getEnv();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), request.timeoutMs ?? 45_000);

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': env.OPENROUTER_APP_URL,
        'X-Title': env.OPENROUTER_APP_NAME,
      },
      body: JSON.stringify({
        model,
        temperature: request.temperature ?? 0.2,
        max_tokens: request.maxTokens ?? 2500,
        response_format: { type: 'json_object' },
        messages: request.messages,
      }),
    });

    const data = (await response.json()) as OpenRouterApiResponse;

    if (!response.ok || data.error) {
      const code = data.error?.code !== undefined ? ` [${String(data.error.code)}]` : '';
      const errMsg = data.error?.message ?? `HTTP ${response.status} ${response.statusText}`;
      throw new Error(`OpenRouter API error (${model}, HTTP ${response.status}${code}): ${errMsg}`);
    }

    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error(`OpenRouter returned empty content for model ${model}`);
    }

    const jsonText = extractJsonString(content);
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(jsonText);
    } catch (parseErr) {
      throw new Error(
        `OpenRouter returned invalid JSON: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
      );
    }

    const validated = request.schema.safeParse(parsedJson);
    if (!validated.success) {
      const issues = validated.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      throw new Error(`OpenRouter JSON failed Zod validation: ${issues}`);
    }

    return validated.data;
  } finally {
    clearTimeout(timeout);
  }
}

export async function callOpenRouterJson<T>(request: OpenRouterJsonRequest<T>): Promise<T> {
  const env = getEnv();
  const primary = request.model ?? activeTextModelOverride ?? env.OPENROUTER_TEXT_MODEL;
  const candidates = Array.from(new Set<string>([primary, ...TEXT_MODEL_FALLBACKS]));

  let lastError: unknown;
  for (const model of candidates) {
    try {
      const result = await requestSingleOpenRouterJson(model, request);
      if (!request.model && model !== primary) {
        activeTextModelOverride = model;
      }
      return result;
    } catch (err) {
      lastError = err;
      if (!isModelUnavailableError(err)) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All OpenRouter text models failed');
}

export async function pingOpenRouter(): Promise<{ ok: boolean; model: string }> {
  const env = getEnv();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    return { ok: true, model: env.OPENROUTER_TEXT_MODEL };
  } finally {
    clearTimeout(timeout);
  }
}
