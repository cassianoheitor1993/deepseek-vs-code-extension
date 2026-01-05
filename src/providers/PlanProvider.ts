import * as vscode from 'vscode';

export class PlanProvider implements vscode.TextDocumentContentProvider {
    public static readonly scheme = 'deepseek-plan';
    private _onDidChange = new vscode.EventEmitter<vscode.Uri>();
    private _plans = new Map<string, string>();

    get onDidChange(): vscode.Event<vscode.Uri> {
        return this._onDidChange.event;
    }

    updatePlan(uri: vscode.Uri, content: string) {
        this._plans.set(uri.toString(), content);
        this._onDidChange.fire(uri);
    }

    provideTextDocumentContent(uri: vscode.Uri): string {
        return this._plans.get(uri.toString()) || '# No Plan Generated Yet';
    }
}
