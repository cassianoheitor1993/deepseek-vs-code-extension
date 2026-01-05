import * as vscode from 'vscode';

export class SecretManager {
    private static readonly KEY = 'deepseek-api-key';

    constructor(private readonly context: vscode.ExtensionContext) {}

    async storeApiKey(apiKey: string): Promise<void> {
        await this.context.secrets.store(SecretManager.KEY, apiKey);
    }

    async getApiKey(): Promise<string | undefined> {
        return await this.context.secrets.get(SecretManager.KEY);
    }

    async deleteApiKey(): Promise<void> {
        await this.context.secrets.delete(SecretManager.KEY);
    }
}
