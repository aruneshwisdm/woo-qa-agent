import Anthropic from '@anthropic-ai/sdk';
import type { AgentConfig } from '../core/types.js';

type ModelTier = 'haiku' | 'sonnet' | 'opus';

const MODEL_MAP: Record<ModelTier, string> = {
  haiku: 'claude-haiku-4-5-20251001',
  sonnet: 'claude-sonnet-4-20250514',
  opus: 'claude-opus-4-20250514',
};

export class AIClient {
  private client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  async chat(tier: ModelTier, prompt: string): Promise<string> {
    const response = await this.client.messages.create({
      model: MODEL_MAP[tier],
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });

    const block = response.content[0];
    if (block.type !== 'text') throw new Error('Unexpected response type');
    return block.text;
  }

  async chatWithImage(tier: ModelTier, prompt: string, base64Image: string): Promise<string> {
    const response = await this.client.messages.create({
      model: MODEL_MAP[tier],
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: 'image/png', data: base64Image },
            },
            { type: 'text', text: prompt },
          ],
        },
      ],
    });

    const block = response.content[0];
    if (block.type !== 'text') throw new Error('Unexpected response type');
    return block.text;
  }

  async chatWithImages(
    tier: ModelTier,
    prompt: string,
    images: Array<{ base64: string; mediaType: string }>,
  ): Promise<string> {
    const content: Array<
      | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
      | { type: 'text'; text: string }
    > = [];

    for (const img of images) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: img.mediaType,
          data: img.base64,
        },
      });
    }

    content.push({ type: 'text', text: prompt });

    const response = await this.client.messages.create({
      model: MODEL_MAP[tier],
      max_tokens: 1024,
      messages: [{ role: 'user', content: content as any }],
    });

    const block = response.content[0];
    if (block.type !== 'text') throw new Error('Unexpected response type');
    return block.text;
  }
}

export function createAIClient(config: AgentConfig): AIClient {
  if (!config.anthropicApiKey) {
    throw new Error('ANTHROPIC_API_KEY is required for AI-powered planning');
  }
  return new AIClient(config.anthropicApiKey);
}
