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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const child_process_1 = require("child_process");
const CoachEngine_1 = require("./coach/CoachEngine");
const CoachWebviewProvider_1 = require("./webview/CoachWebviewProvider");
const SAMPLE_ERROR_CONTEXT = {
    language: 'Python',
    fileName: 'main.py',
    code: `numbers = [1, 2, 3]
print(numbers[5])`,
    error: `Traceback (most recent call last):
  File "main.py", line 2, in <module>
    print(numbers[5])
IndexError: list index out of range`
};
function activate(context) {
    const coachEngine = new CoachEngine_1.CoachEngine();
    const provider = new CoachWebviewProvider_1.CoachWebviewProvider(context.extensionUri, coachEngine);
    const runStatusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    runStatusBarItem.command = 'aiDebuggingCoach.runActivePythonFile';
    runStatusBarItem.text = '$(debug-start) Run with AI Debugging Coach';
    runStatusBarItem.tooltip = 'Run the active Python file and open the coach if a runtime error appears.';
    // The Webview View owns the sidebar UI; the engine owns the teaching state.
    context.subscriptions.push(runStatusBarItem, vscode.window.registerWebviewViewProvider(CoachWebviewProvider_1.CoachWebviewProvider.viewType, provider, {
        webviewOptions: {
            retainContextWhenHidden: true
        }
    }));
    updateRunStatusBarItem(runStatusBarItem);
    context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(() => updateRunStatusBarItem(runStatusBarItem)));
    context.subscriptions.push(vscode.commands.registerCommand('aiDebuggingCoach.openCoach', async () => {
        await provider.open();
    }), vscode.commands.registerCommand('aiDebuggingCoach.simulateRuntimeError', async () => {
        // Stable MVP path: inject a known runtime error instead of intercepting terminal output.
        await provider.startSimulatedError(SAMPLE_ERROR_CONTEXT);
        vscode.window.showInformationMessage('AI Debugging Coach detected a simulated Python IndexError.');
    }), vscode.commands.registerCommand('aiDebuggingCoach.runActivePythonFile', async (uri) => {
        await runActivePythonFileWithCoach(provider, uri);
    }), vscode.commands.registerCommand('aiDebuggingCoach.clearConversation', () => {
        provider.clearConversation();
        vscode.window.showInformationMessage('AI Debugging Coach conversation cleared.');
    }), vscode.commands.registerCommand('aiDebuggingCoach.setOpenAIKey', async () => {
        await setOpenAIKey(provider);
    }), vscode.commands.registerCommand('aiDebuggingCoach.switchModel', async () => {
        await switchModel(provider);
    }));
}
function deactivate() { }
async function setOpenAIKey(provider) {
    const key = await vscode.window.showInputBox({
        title: 'Set OpenAI API Key',
        prompt: 'Stored in VS Code user settings for this prototype/demo. The OPENAI_API_KEY environment variable is safer and takes priority if set.',
        placeHolder: 'sk-...',
        password: true,
        ignoreFocusOut: true,
        validateInput: (value) => {
            if (!value.trim()) {
                return 'Enter an API key, or press Escape to cancel.';
            }
            return undefined;
        }
    });
    if (!key) {
        return;
    }
    await vscode.workspace
        .getConfiguration('aiDebuggingCoach')
        .update('openaiApiKey', key.trim(), vscode.ConfigurationTarget.Global);
    provider.refresh();
    vscode.window.showInformationMessage('OpenAI API key saved for AI Debugging Coach. Environment variable OPENAI_API_KEY still takes priority.');
}
async function switchModel(provider) {
    const currentModel = vscode.workspace
        .getConfiguration('aiDebuggingCoach')
        .get('model', 'gpt-4.1-nano');
    const selected = await vscode.window.showQuickPick([
        {
            label: 'gpt-4.1-nano',
            description: 'Lower cost, recommended for the thesis demo'
        },
        {
            label: 'gpt-4.1-mini',
            description: 'Stronger responses with higher cost'
        }
    ], {
        title: 'Switch AI Debugging Coach Model',
        placeHolder: `Current model: ${currentModel}`,
        ignoreFocusOut: true
    });
    if (!selected) {
        return;
    }
    await vscode.workspace
        .getConfiguration('aiDebuggingCoach')
        .update('model', selected.label, vscode.ConfigurationTarget.Global);
    provider.refresh();
    vscode.window.showInformationMessage(`AI Debugging Coach model switched to ${selected.label}.`);
}
async function runActivePythonFileWithCoach(provider, uri) {
    const editor = vscode.window.activeTextEditor;
    const document = uri ? await vscode.workspace.openTextDocument(uri) : editor?.document;
    if (!document) {
        vscode.window.showWarningMessage('Open a Python file first, then run AI Debugging Coach: Run with AI Debugging Coach.');
        return;
    }
    if (uri) {
        await vscode.window.showTextDocument(document);
    }
    if (document.languageId !== 'python' && !document.fileName.endsWith('.py')) {
        vscode.window.showWarningMessage('The active file does not look like a Python file.');
        return;
    }
    if (document.isUntitled) {
        vscode.window.showWarningMessage('Save the Python file before running it with the coach.');
        return;
    }
    if (document.isDirty) {
        await document.save();
    }
    const pythonCommand = vscode.workspace
        .getConfiguration('aiDebuggingCoach')
        .get('pythonCommand', 'python3');
    const cwd = vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath;
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: 'AI Debugging Coach is running the active Python file...',
        cancellable: false
    }, async () => {
        const result = await runPythonFile(pythonCommand, document.fileName, cwd);
        if (result.traceback) {
            const errorContext = {
                language: 'Python',
                fileName: document.fileName,
                code: getRelevantPythonCode(document, result.traceback),
                error: result.traceback
            };
            await provider.startSimulatedError(errorContext);
            vscode.window.showInformationMessage('AI Debugging Coach captured a Python runtime error.');
            return;
        }
        if (result.exitCode === 0) {
            vscode.window.showInformationMessage('Python file finished without a runtime error.');
            return;
        }
        vscode.window.showWarningMessage('The Python process exited with an error, but no traceback was detected.');
    });
}
function runPythonFile(command, fileName, cwd) {
    return new Promise((resolve) => {
        (0, child_process_1.execFile)(command, ['-u', fileName], { cwd, timeout: 15000 }, (error, stdout, stderr) => {
            const combinedOutput = `${stdout ?? ''}\n${stderr ?? ''}`.trim();
            const traceback = extractPythonTraceback(combinedOutput);
            const exitCode = typeof error === 'object' && error && 'code' in error && typeof error.code === 'number'
                ? error.code
                : 0;
            resolve({ exitCode, traceback });
        });
    });
}
function extractPythonTraceback(output) {
    const tracebackStart = output.indexOf('Traceback (most recent call last):');
    if (tracebackStart === -1) {
        return undefined;
    }
    return output.slice(tracebackStart).trim();
}
function getRelevantPythonCode(document, traceback) {
    const lineMatch = traceback.match(/File ".*?", line (\d+)/);
    const lineNumber = lineMatch ? Number(lineMatch[1]) : undefined;
    if (!lineNumber || Number.isNaN(lineNumber)) {
        return document.getText();
    }
    const zeroBasedLine = lineNumber - 1;
    const start = Math.max(0, zeroBasedLine - 2);
    const end = Math.min(document.lineCount - 1, zeroBasedLine + 2);
    const lines = [];
    for (let index = start; index <= end; index += 1) {
        const marker = index === zeroBasedLine ? '>' : ' ';
        lines.push(`${marker} ${index + 1}: ${document.lineAt(index).text}`);
    }
    return lines.join('\n');
}
function updateRunStatusBarItem(item) {
    const document = vscode.window.activeTextEditor?.document;
    if (document && (document.languageId === 'python' || document.fileName.endsWith('.py'))) {
        item.show();
        return;
    }
    item.hide();
}
//# sourceMappingURL=extension.js.map