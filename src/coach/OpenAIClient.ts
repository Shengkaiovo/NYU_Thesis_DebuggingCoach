import * as vscode from 'vscode';

export interface OpenAIChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenAIStatus {
  hasApiKey: boolean;
  source: 'environment' | 'vscode-setting' | 'none';
  model: string;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

export class OpenAIClient {
  getStatus(): OpenAIStatus {
    const envKey = process.env.OPENAI_API_KEY?.trim();
    const settingKey = this.getConfiguredApiKey();

    return {
      hasApiKey: Boolean(envKey || settingKey),
      source: envKey ? 'environment' : settingKey ? 'vscode-setting' : 'none',
      model: this.getModel()
    };
  }

  getModel(): string {
    return vscode.workspace
      .getConfiguration('aiDebuggingCoach')
      .get<string>('model', 'gpt-4.1-nano');
  }

  async createCoachResponse(messages: OpenAIChatMessage[]): Promise<string> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('OpenAI API key is not configured.');
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: this.getModel(),
        messages,
        temperature: 0.4,
        max_tokens: 220
      })
    });

    const data = (await response.json()) as ChatCompletionResponse;
    if (!response.ok) {
      throw new Error(data.error?.message ?? `OpenAI request failed with status ${response.status}.`);
    }

    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('OpenAI returned an empty response.');
    }

    return content;
  }

  private getApiKey(): string | undefined {
    return process.env.OPENAI_API_KEY?.trim() || this.getConfiguredApiKey();
  }

  private getConfiguredApiKey(): string | undefined {
    return vscode.workspace
      .getConfiguration('aiDebuggingCoach')
      .get<string>('openaiApiKey', '')
      .trim();
  }
}
