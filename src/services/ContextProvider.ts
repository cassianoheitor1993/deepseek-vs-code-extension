import * as vscode from 'vscode';

export class ContextProvider {
    async getWorkspaceContext(): Promise<string> {
        const activeEditor = vscode.window.activeTextEditor;
        let context = '';

        if (activeEditor) {
            const fileName = activeEditor.document.fileName;
            const text = activeEditor.document.getText();
            context += `Active File: ${fileName}\n\nContent:\n${text}\n`;
        }

        // Add more context gathering logic here (e.g., file tree, relevant snippets)
        return context;
    }
}
