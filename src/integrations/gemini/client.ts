// OpenRouter-backed Gemini AI client for NeuraOS.
const OPENROUTER_MODEL = 'google/gemini-2.0-flash-001';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

const normalizeApiKey = (apiKey: string | undefined): string =>
  (apiKey || '').trim().replace(/^['"]|['"]$/g, '');

export const getGeminiApiKey = (): string =>
  normalizeApiKey(import.meta.env.VITE_OPENROUTER_API_KEY || import.meta.env.VITE_GEMINI_API_KEY);

export class GeminiClient {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = normalizeApiKey(apiKey);
  }

  hasApiKey(): boolean {
    return this.apiKey.length > 0;
  }

  private async getErrorMessage(response: Response): Promise<string> {
    try {
      const data = await response.json();
      const apiError = data?.error;
      const apiMessage = typeof apiError === 'string' ? apiError : apiError?.message;

      if (response.status === 401 || response.status === 403) {
        return 'OpenRouter API key is invalid or not allowed. Check VITE_OPENROUTER_API_KEY.';
      }

      if (response.status === 402) {
        return 'OpenRouter account has insufficient credits for this model.';
      }

      if (response.status === 429) {
        return 'OpenRouter rate limit or quota exceeded. Please wait and try again.';
      }

      if (apiMessage) {
        return `OpenRouter API error ${response.status}: ${apiMessage}`;
      }
    } catch {
      // Fall back to the status text below.
    }

    return `OpenRouter API error ${response.status}: ${response.statusText || 'Request failed'}`;
  }

  private getHeaders(): HeadersInit {
    return {
      'Authorization': `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': window.location.origin,
      'X-Title': 'NeuraOS',
    };
  }

  async generateContent(prompt: string): Promise<string> {
    if (!this.hasApiKey()) {
      throw new Error('OpenRouter API key not configured');
    }

    try {
      const response = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          model: OPENROUTER_MODEL,
          messages: [
            {
              role: 'user',
              content: prompt,
            },
          ],
        })
      });

      if (!response.ok) {
        throw new Error(await this.getErrorMessage(response));
      }

      const data = await response.json();
      return data.choices?.[0]?.message?.content || 'No response generated';
    } catch (error) {
      console.error('OpenRouter API error:', error);
      throw error instanceof Error ? error : new Error('Failed to generate AI response');
    }
  }

  async streamContent(prompt: string, onChunk: (chunk: string) => void): Promise<void> {
    if (!this.hasApiKey()) {
      throw new Error('OpenRouter API key not configured');
    }

    try {
      const response = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          model: OPENROUTER_MODEL,
          stream: true,
          messages: [
            {
              role: 'user',
              content: prompt,
            },
          ],
        })
      });

      if (!response.ok) {
        throw new Error(await this.getErrorMessage(response));
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const payload = line.slice(6).trim();
            if (payload === '[DONE]') return;

            try {
              const data = JSON.parse(payload);
              const text = data.choices?.[0]?.delta?.content;
              if (text) onChunk(text);
            } catch (e) {
              // Ignore parsing errors for SSE
            }
          }
        }
      }
    } catch (error) {
      console.error('OpenRouter streaming error:', error);
      onChunk(`Error: ${error instanceof Error ? error.message : 'Failed to stream AI response'}`);
    }
  }
}

export const geminiClient = new GeminiClient(getGeminiApiKey());
