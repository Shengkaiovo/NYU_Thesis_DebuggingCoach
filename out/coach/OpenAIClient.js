"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.OpenAIClient = void 0;
const vscode = __importStar(require("vscode"));
class OpenAIClient {
    getStatus() {
        const envKey = process.env.OPENAI_API_KEY?.trim();
        const settingKey = this.getConfiguredApiKey();
        return {
            hasApiKey: Boolean(envKey || settingKey),
            source: envKey ? 'environment' : settingKey ? 'vscode-setting' : 'none',
            model: this.getModel()
        };
    }
    getModel() {
        return vscode.workspace
            .getConfiguration('aiDebuggingCoach')
            .get('model', 'gpt-4.1-nano');
    }
    async createCoachResponse(messages) {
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
        const data = (await response.json());
        if (!response.ok) {
            throw new Error(data.error?.message ?? `OpenAI request failed with status ${response.status}.`);
        }
        const content = data.choices?.[0]?.message?.content?.trim();
        if (!content) {
            throw new Error('OpenAI returned an empty response.');
        }
        return content;
    }
    getApiKey() {
        return process.env.OPENAI_API_KEY?.trim() || this.getConfiguredApiKey();
    }
    getConfiguredApiKey() {
        return vscode.workspace
            .getConfiguration('aiDebuggingCoach')
            .get('openaiApiKey', '')
            .trim();
    }
}
exports.OpenAIClient = OpenAIClient;
//# sourceMappingURL=OpenAIClient.js.map