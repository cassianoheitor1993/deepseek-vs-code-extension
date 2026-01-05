import * as vscode from 'vscode';

export class PlanCodeLensProvider implements vscode.CodeLensProvider {
    
    provideCodeLenses(document: vscode.TextDocument, token: vscode.CancellationToken): vscode.CodeLens[] {
        const codeLenses: vscode.CodeLens[] = [];
        const text = document.getText();
        const regex = /```(\w+)?\n([\s\S]*?)\n```/g;
        let match;

        while ((match = regex.exec(text)) !== null) {
            const startPos = document.positionAt(match.index);
            const endPos = document.positionAt(match.index + match[0].length);
            const range = new vscode.Range(startPos, endPos);
            
            const code = match[2];
            const lang = match[1] || 'text';

            const cmd: vscode.Command = {
                title: 'Insert Code',
                command: 'deepseek-assistant.insertCode',
                arguments: [code]
            };

            codeLenses.push(new vscode.CodeLens(range, cmd));
        }

        return codeLenses;
    }
}
