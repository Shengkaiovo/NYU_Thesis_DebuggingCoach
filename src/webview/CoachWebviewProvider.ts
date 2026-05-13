import * as vscode from 'vscode';
import { CoachEngine, ErrorContext } from '../coach/CoachEngine';

type WebviewMessage =
  | { type: 'ready' }
  | { type: 'sendMessage'; text: string }
  | { type: 'clearConversation' };

export class CoachWebviewProvider implements vscode.WebviewViewProvider {
  static readonly viewType = 'aiDebuggingCoach.coachView';

  private view: vscode.WebviewView | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly coachEngine: CoachEngine
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;

    // Keep the Webview small and predictable: scripts plus local static assets only.
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')]
    };

    webviewView.webview.html = this.getHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage((message: WebviewMessage) => {
      void this.handleMessage(message);
    });

    this.postState();
  }

  async open(): Promise<void> {
    await vscode.commands.executeCommand('workbench.view.extension.aiDebuggingCoach');
    await vscode.commands.executeCommand(`${CoachWebviewProvider.viewType}.focus`);
    this.postState();
  }

  async startSimulatedError(errorContext: ErrorContext): Promise<void> {
    this.coachEngine.startErrorSession(errorContext);
    await this.open();
    this.postState();
  }

  clearConversation(): void {
    this.coachEngine.clear();
    this.postState();
  }

  refresh(): void {
    this.postState();
  }

  private async handleMessage(message: WebviewMessage): Promise<void> {
    if (message.type === 'ready') {
      this.postState();
      return;
    }

    if (message.type === 'clearConversation') {
      this.clearConversation();
      return;
    }

    if (message.type === 'sendMessage') {
      const text = message.text.trim();
      if (!text) {
        return;
      }

      // All learner turns go through the same engine, which chooses OpenAI or fallback mode.
      this.view?.webview.postMessage({ type: 'thinking', value: true });
      try {
        await this.coachEngine.respondToLearner(text);
        this.postState();
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'Unknown error.';
        vscode.window.showErrorMessage(`AI Debugging Coach failed to respond: ${detail}`);
      } finally {
        this.view?.webview.postMessage({ type: 'thinking', value: false });
      }
    }
  }

  private postState(): void {
    this.view?.webview.postMessage({
      type: 'state',
      state: this.coachEngine.getSnapshot()
    });
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = getNonce();
    const stylesUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'media', 'styles.css'));
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'media', 'main.js'));

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="${stylesUri}" rel="stylesheet">
  <title>AI Debugging Coach</title>
</head>
<body>
  <main class="app-shell">
    <header class="coach-header">
      <div>
        <h1>AI Debugging Coach</h1>
        <p>I’ll help you reason through the bug. I won’t jump straight to the answer unless you’re stuck.</p>
      </div>
      <button class="icon-button" id="clearButton" title="Clear conversation" aria-label="Clear conversation">Clear</button>
    </header>

    <section class="status-row" aria-live="polite">
      <span class="status-pill" id="apiStatus">Checking coach mode...</span>
    </section>

    <section class="stage-panel" aria-label="Debugging stage">
      <ol id="stageList"></ol>
    </section>

    <section id="errorCard" class="error-card hidden" aria-label="Detected runtime error">
      <div class="error-card-header">
        <span>Detected runtime error</span>
        <span id="errorLanguage"></span>
      </div>
      <pre id="errorText"></pre>
      <div class="code-label">Relevant code</div>
      <pre id="codeText"></pre>
    </section>

    <section class="quick-actions" aria-label="Quick start prompts">
      <button data-prompt="Can you help me explain what this error means?">Explain the error</button>
      <button data-prompt="Help me find where to look in the code.">Help me find where to look</button>
      <button data-prompt="Can you check whether my reasoning so far is on the right track?">Check my reasoning</button>
      <button data-prompt="I’m stuck. Please scaffold this more directly.">I’m stuck</button>
    </section>

    <section class="chat-panel" id="chatPanel" aria-label="Coach conversation"></section>

    <div class="thinking hidden" id="thinking">Coach is thinking...</div>

    <form class="composer" id="composer">
      <textarea id="messageInput" rows="2" placeholder="Describe what you expected, what happened, or what you think caused the bug."></textarea>
      <button id="sendButton" type="submit">Send</button>
    </form>
  </main>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let nonce = '';
  for (let i = 0; i < 32; i += 1) {
    nonce += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return nonce;
}
