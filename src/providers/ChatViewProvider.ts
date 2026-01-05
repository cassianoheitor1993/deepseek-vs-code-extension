import * as vscode from 'vscode';
import { DeepSeekService } from '../services/DeepSeekService';
import { SecretManager } from '../services/SecretManager';
import { ContextProvider } from '../services/ContextProvider';
import { Orchestrator } from '../agent/Orchestrator';
import { ToolRegistry } from '../agent/ToolRegistry';
import { PlanProvider } from './PlanProvider';

export class ChatViewProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'deepseek-assistant.chatView';
    private _view?: vscode.WebviewView;
    private _secretManager: SecretManager;
    private _contextProvider: ContextProvider;
    private _toolRegistry: ToolRegistry;

    constructor(
        private readonly _extensionUri: vscode.Uri,
        private readonly _context: vscode.ExtensionContext,
        private readonly _planProvider: PlanProvider
    ) {
        this._secretManager = new SecretManager(_context);
        this._contextProvider = new ContextProvider();
        this._toolRegistry = new ToolRegistry();
    }

    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken,
    ) {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

        webviewView.webview.onDidReceiveMessage(async data => {
            switch (data.type) {
                case 'sendMessage':
                    await this._handleMessage(data);
                    break;
                case 'saveHistory':
                    this._context.globalState.update('chatHistory', data.history);
                    break;
                case 'loadHistory':
                    const history = this._context.globalState.get('chatHistory', []);
                    webviewView.webview.postMessage({ type: 'historyLoaded', history });
                    break;
                case 'clearHistory':
                    this._context.globalState.update('chatHistory', []);
                    break;
            }
        });
    }

    private async _handleMessage(data: any) {
        if (!this._view) { return; }

        const apiKey = await this._secretManager.getApiKey();
        if (!apiKey) {
            this._view.webview.postMessage({ type: 'error', message: 'API Key not set. Run "DeepSeek: Set API Key".' });
            return;
        }

        const deepSeekService = new DeepSeekService(apiKey);
        const workspaceContext = await this._contextProvider.getWorkspaceContext();
        const model = data.model || vscode.workspace.getConfiguration('deepseek').get('defaultModel');

        try {
            let responseText = '';
            
            if (data.mode === 'agent') {
                const orchestrator = new Orchestrator(deepSeekService, this._toolRegistry, (msg) => {
                    this._view?.webview.postMessage({ 
                        type: 'receiveMessage', 
                        text: `🤖 ${msg}`,
                        sessionId: data.sessionId
                    });
                });
                
                this._view.webview.postMessage({ 
                    type: 'receiveMessage', 
                    text: "Agent started. Please check notifications for approvals.",
                    sessionId: data.sessionId
                });

                await orchestrator.runTask(data.text, workspaceContext);
                responseText = "Agent task finished.";

            } else {
                // Ask or Plan
                const systemPrompt = data.mode === 'plan' 
                    ? 'You are an expert software architect. Create a detailed plan.' 
                    : 'You are a helpful coding assistant. Answer based on context.';
                
                const messages = [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: `Context:\n${workspaceContext}` },
                    ...data.messages
                ];

                responseText = await deepSeekService.chat(messages, model);

                if (data.mode === 'plan') {
                    const uri = vscode.Uri.parse(`${PlanProvider.scheme}:Plan.md`);
                    this._planProvider.updatePlan(uri, responseText);
                    const doc = await vscode.workspace.openTextDocument(uri);
                    await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.One });
                }
            }

            this._view.webview.postMessage({ 
                type: 'receiveMessage', 
                text: responseText,
                sessionId: data.sessionId
            });

        } catch (error: any) {
            this._view.webview.postMessage({ type: 'error', message: error.message });
        }
    }

    private _getHtmlForWebview(webview: vscode.Webview) {
        return `<!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>DeepSeek Chat</title>
                <style>
                    :root {
                        --vscode-editor-background: #1e1e1e;
                        --vscode-editor-foreground: #d4d4d4;
                        --vscode-button-background: #0e639c;
                        --vscode-button-foreground: #ffffff;
                        --vscode-button-hoverBackground: #1177bb;
                        --vscode-input-background: #3c3c3c;
                        --vscode-input-foreground: #cccccc;
                    }
                    body {
                        background-color: var(--vscode-editor-background);
                        color: var(--vscode-editor-foreground);
                        font-family: var(--vscode-font-family);
                        margin: 0;
                        padding: 0;
                        display: flex;
                        flex-direction: column;
                        height: 100vh;
                    }
                    #header {
                        padding: 10px;
                        border-bottom: 1px solid #333;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                    }
                    #chat-container {
                        flex: 1;
                        overflow-y: auto;
                        padding: 10px;
                        display: flex;
                        flex-direction: column;
                        gap: 10px;
                    }
                    .message {
                        padding: 8px 12px;
                        border-radius: 6px;
                        max-width: 85%;
                        word-wrap: break-word;
                    }
                    .user-message {
                        background-color: #2b2b2b;
                        align-self: flex-end;
                        border: 1px solid #333;
                    }
                    .assistant-message {
                        background-color: transparent;
                        align-self: flex-start;
                    }
                    #input-area {
                        padding: 10px;
                        border-top: 1px solid #333;
                        background-color: var(--vscode-editor-background);
                    }
                    #controls {
                        display: flex;
                        gap: 5px;
                        margin-bottom: 5px;
                    }
                    select {
                        background: var(--vscode-input-background);
                        color: var(--vscode-input-foreground);
                        border: 1px solid #333;
                        padding: 4px;
                        border-radius: 4px;
                    }
                    textarea {
                        width: 100%;
                        background: var(--vscode-input-background);
                        color: var(--vscode-input-foreground);
                        border: 1px solid #333;
                        border-radius: 4px;
                        padding: 8px;
                        resize: none;
                        font-family: inherit;
                        box-sizing: border-box;
                    }
                    button {
                        background: var(--vscode-button-background);
                        color: var(--vscode-button-foreground);
                        border: none;
                        padding: 6px 12px;
                        border-radius: 4px;
                        cursor: pointer;
                    }
                    button:hover {
                        background: var(--vscode-button-hoverBackground);
                    }
                    #history-sidebar {
                        position: absolute;
                        top: 0;
                        left: 0;
                        bottom: 0;
                        width: 200px;
                        background: #252526;
                        border-right: 1px solid #333;
                        transform: translateX(-100%);
                        transition: transform 0.3s;
                        z-index: 100;
                        padding: 10px;
                    }
                    #history-sidebar.open {
                        transform: translateX(0);
                    }
                    .history-item {
                        padding: 8px;
                        cursor: pointer;
                        border-bottom: 1px solid #333;
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                    }
                    .history-item:hover {
                        background: #333;
                    }
                </style>
            </head>
            <body>
                <div id="history-sidebar">
                    <h3>History</h3>
                    <div id="history-list"></div>
                    <button id="clear-history-btn" style="margin-top: 10px; width: 100%;">Clear History</button>
                </div>

                <div id="header">
                    <button id="toggle-history">🕒</button>
                    <span>DeepSeek</span>
                    <button id="new-chat">+</button>
                </div>

                <div id="chat-container"></div>

                <div id="input-area">
                    <div id="controls">
                        <select id="mode-select">
                            <option value="ask">Ask</option>
                            <option value="plan">Plan</option>
                            <option value="agent">Agent</option>
                        </select>
                        <select id="model-select">
                            <option value="deepseek-chat">DeepSeek Chat</option>
                            <option value="deepseek-coder">DeepSeek Coder</option>
                        </select>
                    </div>
                    <textarea id="user-input" rows="3" placeholder="Ask anything... (Shift+Enter for new line)"></textarea>
                </div>

                <script>
                    const vscode = acquireVsCodeApi();
                    const chatContainer = document.getElementById('chat-container');
                    const userInput = document.getElementById('user-input');
                    const historySidebar = document.getElementById('history-sidebar');
                    const historyList = document.getElementById('history-list');
                    
                    let chats = [];
                    let currentSessionId = null;

                    // Load history on startup
                    vscode.postMessage({ type: 'loadHistory' });

                    window.addEventListener('message', event => {
                        const message = event.data;
                        switch (message.type) {
                            case 'receiveMessage':
                                addMessage('assistant', message.text);
                                saveCurrentChat();
                                break;
                            case 'historyLoaded':
                                chats = message.history || [];
                                renderHistory();
                                if (chats.length > 0) {
                                    loadChat(chats[0].id);
                                } else {
                                    startNewChat();
                                }
                                break;
                            case 'error':
                                addMessage('assistant', 'Error: ' + message.message);
                                break;
                        }
                    });

                    function startNewChat() {
                        currentSessionId = Date.now().toString();
                        chatContainer.innerHTML = '';
                        chats.unshift({ id: currentSessionId, title: 'New Chat', messages: [] });
                        renderHistory();
                    }

                    function loadChat(id) {
                        const chat = chats.find(c => c.id === id);
                        if (chat) {
                            currentSessionId = id;
                            chatContainer.innerHTML = '';
                            chat.messages.forEach(m => addMessage(m.role, m.content, false));
                        }
                    }

                    function addMessage(role, content, save = true) {
                        const div = document.createElement('div');
                        div.className = 'message ' + (role === 'user' ? 'user-message' : 'assistant-message');
                        div.textContent = content; // Use innerHTML if you want markdown rendering
                        chatContainer.appendChild(div);
                        chatContainer.scrollTop = chatContainer.scrollHeight;

                        if (save && currentSessionId) {
                            const chat = chats.find(c => c.id === currentSessionId);
                            if (chat) {
                                chat.messages.push({ role, content });
                                if (chat.messages.length === 1) {
                                    chat.title = content.substring(0, 30) + '...';
                                    renderHistory();
                                }
                                vscode.postMessage({ type: 'saveHistory', history: chats });
                            }
                        }
                    }

                    function renderHistory() {
                        historyList.innerHTML = '';
                        chats.forEach(chat => {
                            const div = document.createElement('div');
                            div.className = 'history-item';
                            div.textContent = chat.title;
                            div.onclick = () => {
                                loadChat(chat.id);
                                historySidebar.classList.remove('open');
                            };
                            historyList.appendChild(div);
                        });
                    }

                    function sendMessage() {
                        const text = userInput.value.trim();
                        if (!text) return;

                        addMessage('user', text);
                        userInput.value = '';

                        const mode = document.getElementById('mode-select').value;
                        const model = document.getElementById('model-select').value;
                        
                        // Get context from current chat for continuity
                        const chat = chats.find(c => c.id === currentSessionId);
                        const messages = chat ? chat.messages.map(m => ({ role: m.role, content: m.content })) : [];

                        vscode.postMessage({ 
                            type: 'sendMessage', 
                            text, 
                            mode, 
                            model,
                            messages,
                            sessionId: currentSessionId
                        });
                    }

                    userInput.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            sendMessage();
                        }
                    });

                    document.getElementById('new-chat').addEventListener('click', startNewChat);
                    
                    document.getElementById('toggle-history').addEventListener('click', () => {
                        historySidebar.classList.toggle('open');
                    });

                    document.getElementById('clear-history-btn').addEventListener('click', () => {
                        chats = [];
                        renderHistory();
                        startNewChat();
                        vscode.postMessage({ type: 'clearHistory' });
                    });

                </script>
            </body>
            </html>`;
    }
}
