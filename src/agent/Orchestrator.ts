import { DeepSeekService } from '../services/DeepSeekService';
import { ToolRegistry } from './ToolRegistry';
import * as vscode from 'vscode';

export class Orchestrator {
    constructor(
        private deepSeekService: DeepSeekService,
        private toolRegistry: ToolRegistry,
        private logger?: (message: string) => void
    ) {}

    private log(message: string) {
        if (this.logger) {
            this.logger(message);
        } else {
            vscode.window.showInformationMessage(message);
        }
    }

    async runTask(task: string, context: string) {
        let history: any[] = [
            { 
                role: 'system', 
                content: `You are an autonomous coding agent. You can use tools to achieve the user's goal.
                Available tools:
                - writeFile(path, content)
                - executeCommand(command)
                
                IMPORTANT:
                - For 'executeCommand', use non-interactive flags (e.g. 'npm install -y', 'npx -y create-react-app') as you cannot interact with the terminal.
                - The output of the command will be returned to you. Wait for it before proceeding.
                - If you need to read a file, use 'executeCommand' with 'cat <file>'.
                - If you need to list files, use 'executeCommand' with 'ls -R <dir>' or just 'ls'.
                
                Respond with a JSON object:
                {
                    "thought": "your reasoning",
                    "action": { "type": "writeFile" | "executeCommand" | "finish", "params": { ... } }
                }`
            },
            { role: 'user', content: `Context:\n${context}\n\nTask: ${task}` }
        ];

        let iterations = 0;
        const maxIterations = 200;

        while (iterations < maxIterations) {
            const response = await this.deepSeekService.chat(history);
            let result;
            try {
                result = JSON.parse(response);
            } catch (e) {
                // If not JSON, treat as thought and finish
                this.log(`Agent Thought: ${response}`);
                break;
            }

            this.log(`Agent Thought: ${result.thought}`);

            if (result.action.type === 'finish') {
                break;
            }

            let approved = false;
            const config = vscode.workspace.getConfiguration('deepseek');
            const allowedCommands = config.get<string[]>('allowedCommands') || [];
            const autoApproveFiles = config.get<boolean>('autoApproveFileOperations') || false;
            
            if (result.action.type === 'executeCommand' && allowedCommands.includes(result.action.params.command.trim())) {
                approved = true;
                this.log(`Auto-approved command: ${result.action.params.command}`);
            } else if (result.action.type === 'writeFile' && autoApproveFiles) {
                approved = true;
                this.log(`Auto-approved file write: ${result.action.params.path}`);
            } else {
                const userResponse = await vscode.window.showInformationMessage(
                    `Agent wants to ${result.action.type}: ${JSON.stringify(result.action.params)}. Approve?`,
                    'Approve', 'Deny'
                );
                approved = userResponse === 'Approve';
            }

            if (!approved) {
                history.push({ role: 'user', content: 'Action denied by user.' });
                continue;
            }

            let actionResult;
            if (result.action.type === 'writeFile') {
                actionResult = await this.toolRegistry.writeFile(result.action.params.path, result.action.params.content);
            } else if (result.action.type === 'executeCommand') {
                actionResult = await this.toolRegistry.executeCommand(result.action.params.command);
            }

            history.push({ role: 'assistant', content: response });
            history.push({ role: 'user', content: `Action result: ${actionResult}` });
            iterations++;
        }

        this.log('Agent task completed or reached limit.');
    }
}
