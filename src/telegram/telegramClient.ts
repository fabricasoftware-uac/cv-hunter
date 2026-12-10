import { getEnv } from '../config/env.js';

export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

export interface TelegramUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  username?: string;
}

export interface TelegramChat {
  id: number | string;
  type?: string;
}

export interface TelegramMessage {
  message_id: number;
  chat: TelegramChat;
  from?: TelegramUser;
  text?: string;
  caption?: string;
}

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

const TELEGRAM_MESSAGE_LIMIT = 4096;
const TELEGRAM_CAPTION_LIMIT = 1024;

type HtmlToken =
  | { type: 'open'; raw: string; tagName: string }
  | { type: 'close'; raw: string; tagName: string }
  | { type: 'entity'; raw: string }
  | { type: 'text'; raw: string };

function tokenizeTelegramHtml(html: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  let i = 0;

  while (i < html.length) {
    const ch = html[i];
    if (ch === '<') {
      const closeMatch = html.slice(i).match(/^<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>/);
      if (closeMatch) {
        tokens.push({
          type: 'close',
          raw: closeMatch[0],
          tagName: closeMatch[1]!.toLowerCase(),
        });
        i += closeMatch[0].length;
        continue;
      }

      const openMatch = html.slice(i).match(/^<([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^>]*)?>/);
      if (openMatch) {
        if (openMatch[0].endsWith('/>')) {
          tokens.push({ type: 'entity', raw: openMatch[0] });
        } else {
          tokens.push({
            type: 'open',
            raw: openMatch[0],
            tagName: openMatch[1]!.toLowerCase(),
          });
        }
        i += openMatch[0].length;
        continue;
      }

      tokens.push({ type: 'text', raw: '<' });
      i += 1;
      continue;
    }

    if (ch === '&') {
      const entityMatch = html.slice(i).match(/^&(?:[a-zA-Z][a-zA-Z0-9]+|#[0-9]+|#x[0-9a-fA-F]+);/);
      if (entityMatch) {
        tokens.push({ type: 'entity', raw: entityMatch[0] });
        i += entityMatch[0].length;
        continue;
      }

      tokens.push({ type: 'text', raw: '&' });
      i += 1;
      continue;
    }

    let next = i + 1;
    while (next < html.length && html[next] !== '<' && html[next] !== '&') {
      next += 1;
    }
    tokens.push({ type: 'text', raw: html.slice(i, next) });
    i = next;
  }

  return tokens;
}

function splitPlainText(text: string, maxLength: number): string[] {
  if (text.length <= maxLength) {
    return [text];
  }

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > maxLength) {
    const slice = remaining.slice(0, maxLength);
    const minPreferred = Math.max(1, Math.floor(maxLength * 0.3));
    const lastNewline = slice.lastIndexOf('\n');
    const lastSpace = slice.lastIndexOf(' ');

    let cut: number;
    let skipNext = 0;

    if (lastNewline >= minPreferred) {
      cut = lastNewline;
      skipNext = 1;
    } else if (lastSpace >= minPreferred) {
      cut = lastSpace;
      skipNext = 1;
    } else {
      cut = maxLength;
      if (cut > 1) {
        const lastCode = remaining.charCodeAt(cut - 1);
        if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
          cut -= 1;
        }
      }
    }

    chunks.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut + skipNext);
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }

  return chunks;
}

export function splitTelegramHtml(html: string, maxLength: number): string[] {
  if (html.length <= maxLength) {
    return [html];
  }

  const tokens = tokenizeTelegramHtml(html);
  const chunks: string[] = [];
  const openStack: Array<{ raw: string; tagName: string }> = [];
  let buf = '';
  let hasVisibleContent = false;

  const closingTags = (): string =>
    openStack
      .slice()
      .reverse()
      .map((t) => `</${t.tagName}>`)
      .join('');

  const openingTags = (): string => openStack.map((t) => t.raw).join('');

  const flush = (): void => {
    if (!hasVisibleContent) return;
    chunks.push(`${buf}${closingTags()}`);
    buf = openingTags();
    hasVisibleContent = false;
  };

  for (const token of tokens) {
    if (token.type === 'open') {
      const nextClosingLen = closingTags().length + token.tagName.length + 3;
      if (buf.length + token.raw.length + nextClosingLen >= maxLength && hasVisibleContent) {
        flush();
      }
      openStack.push({ raw: token.raw, tagName: token.tagName });
      buf += token.raw;
      continue;
    }

    if (token.type === 'close') {
      let matchIdx = -1;
      for (let j = openStack.length - 1; j >= 0; j -= 1) {
        if (openStack[j]!.tagName === token.tagName) {
          matchIdx = j;
          break;
        }
      }
      if (matchIdx !== -1) {
        const wasTop = matchIdx === openStack.length - 1;
        const [matched] = openStack.splice(matchIdx, 1);
        if (wasTop && matched && buf.endsWith(matched.raw)) {
          buf = buf.slice(0, -matched.raw.length);
        } else {
          buf += token.raw;
        }
      }
      continue;
    }

    if (token.type === 'entity') {
      if (buf.length + token.raw.length + closingTags().length > maxLength && hasVisibleContent) {
        flush();
      }
      buf += token.raw;
      hasVisibleContent = true;
      continue;
    }

    let remaining = token.raw;
    while (remaining.length > 0) {
      const available = maxLength - buf.length - closingTags().length;
      if (remaining.length <= available) {
        buf += remaining;
        hasVisibleContent = true;
        remaining = '';
        break;
      }

      if (available <= 0) {
        if (hasVisibleContent) {
          flush();
          continue;
        }
        break;
      }

      if (
        available === 1 &&
        hasVisibleContent &&
        remaining.length >= 2 &&
        remaining.charCodeAt(0) >= 0xd800 &&
        remaining.charCodeAt(0) <= 0xdbff
      ) {
        flush();
        continue;
      }

      const slice = remaining.slice(0, available);
      const minPreferred = hasVisibleContent ? 1 : Math.max(1, Math.floor(available * 0.3));
      const lastNewline = slice.lastIndexOf('\n');
      const lastSpace = slice.lastIndexOf(' ');

      let cut: number;
      let skipNext = 0;

      if (lastNewline >= minPreferred) {
        cut = lastNewline;
        skipNext = 1;
      } else if (lastSpace >= minPreferred) {
        cut = lastSpace;
        skipNext = 1;
      } else {
        cut = available;
        if (cut > 1) {
          const lastCode = remaining.charCodeAt(cut - 1);
          if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
            cut -= 1;
          }
        }
      }

      const piece = remaining.slice(0, cut);
      if (piece.length > 0) {
        buf += piece;
        hasVisibleContent = true;
      }
      flush();
      remaining = remaining.slice(cut + skipNext);
    }
  }

  if (hasVisibleContent) {
    chunks.push(`${buf}${closingTags()}`);
  }

  return chunks.length > 0 ? chunks : [html.slice(0, maxLength)];
}

export class TelegramClient {
  private readonly baseUrl: string;

  constructor(botToken?: string) {
    const token = botToken ?? getEnv().TELEGRAM_BOT_TOKEN;
    this.baseUrl = `https://api.telegram.org/bot${token}`;
  }

  private async requestJson<T>(method: string, payload?: Record<string, unknown>): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(`${this.baseUrl}/${method}`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: payload ? JSON.stringify(payload) : undefined,
      });
      const data = (await res.json()) as TelegramApiResponse<T>;
      if (!res.ok || !data.ok || data.result === undefined) {
        throw new Error(`Telegram API ${method} error: ${data.description ?? `HTTP ${res.status}`}`);
      }
      return data.result;
    } finally {
      clearTimeout(timer);
    }
  }

  async getMe(): Promise<TelegramUser> {
    return this.requestJson<TelegramUser>('getMe');
  }

  async sendMessage(
    chatId: string | number,
    text: string,
    replyMarkup?: InlineKeyboardMarkup,
    parseMode: 'HTML' | 'Markdown' | undefined = 'HTML',
  ): Promise<TelegramMessage> {
    const chunks =
      parseMode === 'HTML'
        ? splitTelegramHtml(text, TELEGRAM_MESSAGE_LIMIT)
        : splitPlainText(text, TELEGRAM_MESSAGE_LIMIT);

    let lastMessage: TelegramMessage | undefined;
    for (let i = 0; i < chunks.length; i += 1) {
      const isLast = i === chunks.length - 1;
      lastMessage = await this.requestJson<TelegramMessage>('sendMessage', {
        chat_id: String(chatId),
        text: chunks[i]!,
        parse_mode: parseMode,
        disable_web_page_preview: true,
        ...(isLast && replyMarkup ? { reply_markup: replyMarkup } : {}),
      });
    }

    return lastMessage!;
  }

  async sendDocument(
    chatId: string | number,
    buffer: Buffer,
    filename: string,
    caption?: string,
    replyMarkup?: InlineKeyboardMarkup,
  ): Promise<TelegramMessage> {
    let documentCaption: string | undefined;
    let overflowCaption: string | undefined;

    if (caption) {
      if (caption.length <= TELEGRAM_CAPTION_LIMIT) {
        documentCaption = caption;
      } else {
        const captionChunks = splitTelegramHtml(caption, TELEGRAM_CAPTION_LIMIT);
        documentCaption = captionChunks[0];
        if (captionChunks.length > 1) {
          overflowCaption = captionChunks.slice(1).join('\n');
        }
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    let docMessage: TelegramMessage;

    try {
      const form = new FormData();
      form.append('chat_id', String(chatId));
      const blob = new Blob([new Uint8Array(buffer)], { type: 'application/pdf' });
      form.append('document', blob, filename);

      if (documentCaption) {
        form.append('caption', documentCaption);
        form.append('parse_mode', 'HTML');
      }

      if (replyMarkup) {
        form.append('reply_markup', JSON.stringify(replyMarkup));
      }

      const res = await fetch(`${this.baseUrl}/sendDocument`, {
        method: 'POST',
        signal: controller.signal,
        body: form,
      });

      const data = (await res.json()) as TelegramApiResponse<TelegramMessage>;
      if (!res.ok || !data.ok || !data.result) {
        throw new Error(`Telegram sendDocument error: ${data.description ?? `HTTP ${res.status}`}`);
      }
      docMessage = data.result;
    } finally {
      clearTimeout(timer);
    }

    if (overflowCaption) {
      await this.sendMessage(chatId, overflowCaption, undefined, 'HTML');
    }

    return docMessage;
  }

  async answerCallbackQuery(callbackQueryId: string, text?: string): Promise<boolean> {
    return this.requestJson<boolean>('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      ...(text ? { text: text.slice(0, 180) } : {}),
    });
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
