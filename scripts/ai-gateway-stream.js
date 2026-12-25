#!/usr/bin/env node
/* eslint-disable */
/**
 * Stream text from Vercel AI Gateway using its OpenAI-compatible endpoint.
 *
 * Usage:
 *   npm run ai:stream
 *   npm run ai:stream -- "Write a short packing list for a hiking trip."
 */
const fs = require('fs');
const path = require('path');

const MODEL = 'openai/gpt-6-astra';
const ENDPOINT = 'https://ai-gateway.vercel.sh/v1/chat/completions';
const DEFAULT_PROMPT = 'Invent a new holiday and describe its traditions.';

// Load local secrets without overriding variables already present in the environment.
function loadLocalEnv() {
    if (process.env.AI_GATEWAY_API_KEY) return;

    const envPath = path.join(__dirname, '..', '.env.local');
    if (!fs.existsSync(envPath)) return;

    const line = fs
        .readFileSync(envPath, 'utf8')
        .split(/\r?\n/)
        .find((entry) => /^\s*(?:export\s+)?AI_GATEWAY_API_KEY\s*=/.test(entry));
    if (!line) return;

    const value = line
        .slice(line.indexOf('=') + 1)
        .trim()
        .replace(/^(['"])(.*)\1$/, '$2');
    if (value) process.env.AI_GATEWAY_API_KEY = value;
}

async function streamText(prompt = DEFAULT_PROMPT, { onText } = {}) {
    loadLocalEnv();

    const apiKey = process.env.AI_GATEWAY_API_KEY;
    if (!apiKey) {
        throw new Error('Set AI_GATEWAY_API_KEY in the environment or .env.local.');
    }

    const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
        },
        body: JSON.stringify({
            model: MODEL,
            messages: [{ role: 'user', content: prompt }],
            stream: true,
        }),
    });

    if (!response.ok) {
        let detail = '';
        try {
            const body = await response.json();
            const error = body.error || body;
            detail = [error.type, error.message].filter(Boolean).join(': ');
        } catch (_) {
            detail = (await response.text()).slice(0, 500);
        }
        const error = new Error(`AI Gateway request failed (${response.status})${detail ? `: ${detail}` : ''}`);
        error.status = response.status;
        throw error;
    }
    if (!response.body) throw new Error('AI Gateway returned no response body.');

    const decoder = new TextDecoder();
    let buffer = '';
    let text = '';
    let model = MODEL;
    let usage = null;

    const handleEvent = (eventBlock) => {
        const data = eventBlock
            .split(/\r?\n/)
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trimStart())
            .join('\n');
        if (!data) return false;
        if (data === '[DONE]') return true;

        let payload;
        try {
            payload = JSON.parse(data);
        } catch (_) {
            return false;
        }
        if (payload.error) {
            const detail = [payload.error.type, payload.error.message].filter(Boolean).join(': ');
            throw new Error(`AI Gateway stream error${detail ? `: ${detail}` : ''}`);
        }
        if (payload.model) model = payload.model;
        if (payload.usage) usage = payload.usage;

        const content = payload.choices?.[0]?.delta?.content;
        const chunk = typeof content === 'string'
            ? content
            : Array.isArray(content)
                ? content.map((part) => part?.text || '').join('')
                : '';
        if (chunk) {
            text += chunk;
            if (onText) onText(chunk);
        }
        return false;
    };

    let done = false;
    for await (const value of response.body) {
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';
        for (const block of blocks) {
            if (handleEvent(block)) {
                done = true;
                break;
            }
        }
        if (done) break;
    }
    if (!done && buffer.trim()) handleEvent(buffer);

    return { text, model, usage };
}

async function main() {
    const prompt = process.argv.slice(2).join(' ').trim() || DEFAULT_PROMPT;
    const result = await streamText(prompt, {
        onText: (chunk) => process.stdout.write(chunk),
    });
    process.stdout.write('\n');
    if (process.env.AI_GATEWAY_DEBUG === '1') {
        console.error(JSON.stringify({ model: result.model, usage: result.usage }));
    }
}

if (require.main === module) {
    main().catch((error) => {
        console.error(error.message || error);
        process.exit(1);
    });
}

module.exports = { streamText, MODEL };
