import * as vscode from 'vscode';
import * as path from 'path';
import * as cp from 'child_process';

export class ToolRegistry {
    private outputChannel: vscode.OutputChannel;

    constructor() {
        this.outputChannel = vscode.window.createOutputChannel('DeepSeek Agent');
    }

    async writeFile(filePath: string, content: string): Promise<string> {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) {
            throw new Error('No workspace folder open');
        }

        const fullPath = path.isAbsolute(filePath) 
            ? vscode.Uri.file(filePath) 
            : vscode.Uri.joinPath(workspaceFolders[0].uri, filePath);

        const data = Buffer.from(content, 'utf8');
        await vscode.workspace.fs.writeFile(fullPath, data);
        return `Successfully wrote to ${filePath}`;
    }

    async executeCommand(command: string): Promise<string> {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        const cwd = workspaceFolders ? workspaceFolders[0].uri.fsPath : undefined;

        this.outputChannel.show(true);
        this.outputChannel.appendLine(`> ${command}`);

        return new Promise((resolve, reject) => {
            cp.exec(command, { cwd }, (error, stdout, stderr) => {
                if (stdout) {
                    this.outputChannel.append(stdout);
                }
                if (stderr) {
                    this.outputChannel.append(stderr);
                }

                if (error) {
                    resolve(`Command failed: ${error.message}\nStderr: ${stderr}`);
                } else {
                    resolve(`Command finished successfully.\nStdout: ${stdout}\nStderr: ${stderr}`);
                }
            });
        });
    }

}
