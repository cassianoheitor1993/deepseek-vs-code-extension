import OpenAI from 'openai';

export class DeepSeekService {
    private client: OpenAI | undefined;

    constructor(apiKey: string) {
        this.client = new OpenAI({
            baseURL: 'https://api.deepseek.com',
            apiKey: apiKey,
        });
    }

    async chat(messages: any[], model: string = 'deepseek-chat') {
        if (!this.client) {
            throw new Error('DeepSeek client not initialized');
        }
        const response = await this.client.chat.completions.create({
            model: model,
            messages: messages,
            stream: false,
        });
        return response.choices[0]?.message?.content || '';
    }
}
