import * as vscode from 'vscode';
import { ChatViewProvider } from './providers/ChatViewProvider';
import { PlanProvider } from './providers/PlanProvider';
import { PlanCodeLensProvider } from './providers/PlanCodeLensProvider';
import { SecretManager } from './services/SecretManager';
import { DeepSeekService } from './services/DeepSeekService';
import { ContextProvider } from './services/ContextProvider';
import { Orchestrator } from './agent/Orchestrator';
import { ToolRegistry } from './agent/ToolRegistry';

export async function activate(context: vscode.ExtensionContext) {
	console.log('DeepSeek Assistant is now active!');

	const secretManager = new SecretManager(context);
	const contextProvider = new ContextProvider();
	const toolRegistry = new ToolRegistry();
	const planProvider = new PlanProvider();

	context.subscriptions.push(
		vscode.workspace.registerTextDocumentContentProvider(PlanProvider.scheme, planProvider)
	);

	context.subscriptions.push(
		vscode.languages.registerCodeLensProvider({ scheme: PlanProvider.scheme }, new PlanCodeLensProvider())
	);

	context.subscriptions.push(
		vscode.commands.registerCommand('deepseek-assistant.insertCode', async (code: string) => {
			const editor = vscode.window.activeTextEditor;
			if (editor) {
				editor.edit(editBuilder => {
					editBuilder.insert(editor.selection.active, code);
				});
			} else {
				vscode.window.showErrorMessage('No active editor to insert code into. Please open a file first.');
			}
		})
	);

	const chatProvider = new ChatViewProvider(context.extensionUri, context, planProvider);
	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider(ChatViewProvider.viewType, chatProvider)
	);

	context.subscriptions.push(
		vscode.commands.registerCommand('deepseek-assistant.setApiKey', async () => {
			const apiKey = await vscode.window.showInputBox({
				prompt: 'Enter your DeepSeek API Key',
				password: true
			});
			if (apiKey) {
				await secretManager.storeApiKey(apiKey);
				vscode.window.showInformationMessage('DeepSeek API Key saved successfully!');
			}
		})
	);

	context.subscriptions.push(
		vscode.commands.registerCommand('deepseek-assistant.ask', async (question?: string) => {
			const apiKey = await secretManager.getApiKey();
			if (!apiKey) {
				vscode.window.showErrorMessage('DeepSeek API Key not set. Please use "DeepSeek: Set API Key" command.');
				return;
			}

			const userQuestion = question || await vscode.window.showInputBox({ prompt: 'What do you want to know?' });
			if (!userQuestion) { return; }

			const deepSeekService = new DeepSeekService(apiKey);
			const workspaceContext = await contextProvider.getWorkspaceContext();

			const messages = [
				{ role: 'system', content: 'You are a helpful coding assistant. Answer the question based on the provided code context.' },
				{ role: 'user', content: `Context:\n${workspaceContext}\n\nQuestion: ${userQuestion}` }
			];

			try {
				const answer = await deepSeekService.chat(messages);
				vscode.window.showInformationMessage(`DeepSeek: ${answer}`);
			} catch (error: any) {
				vscode.window.showErrorMessage(`Error: ${error.message}`);
			}
		})
	);

	context.subscriptions.push(
		vscode.commands.registerCommand('deepseek-assistant.plan', async (goal?: string) => {
			const apiKey = await secretManager.getApiKey();
			if (!apiKey) {
				vscode.window.showErrorMessage('DeepSeek API Key not set. Please use "DeepSeek: Set API Key" command.');
				return;
			}

			const userGoal = goal || await vscode.window.showInputBox({ prompt: 'What is your goal?' });
			if (!userGoal) { return; }

			const deepSeekService = new DeepSeekService(apiKey);
			const workspaceContext = await contextProvider.getWorkspaceContext();

			const messages = [
				{ 
					role: 'system', 
					content: 'You are an expert software architect. Create a detailed, step-by-step plan to achieve the user\'s goal. Output the plan in markdown format.' 
				},
				{ role: 'user', content: `Context:\n${workspaceContext}\n\nGoal: ${userGoal}` }
			];

			try {
				const plan = await deepSeekService.chat(messages);
				const uri = vscode.Uri.parse(`${PlanProvider.scheme}:Plan.md`);
				planProvider.updatePlan(uri, plan);
				const doc = await vscode.workspace.openTextDocument(uri);
				await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.Two });
			} catch (error: any) {
				vscode.window.showErrorMessage(`Error: ${error.message}`);
			}
		})
	);

	context.subscriptions.push(
		vscode.commands.registerCommand('deepseek-assistant.agent', async (task?: string) => {
			const apiKey = await secretManager.getApiKey();
			if (!apiKey) {
				vscode.window.showErrorMessage('DeepSeek API Key not set. Please use "DeepSeek: Set API Key" command.');
				return;
			}

			const userTask = task || await vscode.window.showInputBox({ prompt: 'What task should the agent perform?' });
			if (!userTask) { return; }

			const deepSeekService = new DeepSeekService(apiKey);
			const workspaceContext = await contextProvider.getWorkspaceContext();
			const orchestrator = new Orchestrator(deepSeekService, toolRegistry);

			try {
				await orchestrator.runTask(userTask, workspaceContext);
			} catch (error: any) {
				vscode.window.showErrorMessage(`Agent Error: ${error.message}`);
			}
		})
	);
}

export function deactivate() {}
