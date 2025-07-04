'use server';

/**
 * @fileOverview This file defines a Genkit flow for interpreting user voice commands.
 *
 * - interpretVoiceCommand - A function that takes voice input and returns the interpreted intent.
 * - InterpretVoiceCommandInput - The input type for the interpretVoiceCommand function.
 * - InterpretVoiceCommandOutput - The return type for the interpretVoiceCommand function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const InterpretVoiceCommandInputSchema = z.object({
  voiceCommand: z
    .string()
    .describe('The voice command to interpret.'),
});
export type InterpretVoiceCommandInput = z.infer<typeof InterpretVoiceCommandInputSchema>;

const InterpretVoiceCommandOutputSchema = z.object({
  intent: z.string().describe('The interpreted intent of the voice command. Examples: "open_website", "open_app", "search", "call", "text".'),
  action: z.string().describe('The core action to be executed based on the intent. E.g., "open google.com", "What is the weather?", "call mom".'),
});
export type InterpretVoiceCommandOutput = z.infer<typeof InterpretVoiceCommandOutputSchema>;

export async function interpretVoiceCommand(input: InterpretVoiceCommandInput): Promise<InterpretVoiceCommandOutput> {
  return interpretVoiceCommandFlow(input);
}

const prompt = ai.definePrompt({
  name: 'interpretVoiceCommandPrompt',
  input: {schema: InterpretVoiceCommandInputSchema},
  output: {schema: InterpretVoiceCommandOutputSchema},
  prompt: `You are Chiku, an AI voice command interpreter for a mobile phone.

You will receive a voice command from the user and interpret it to determine their intent and the action to be performed.

Here are some examples:
- User command: "Can you open google.com for me?" -> intent: "open_website", action: "open google.com"
- User command: "go to firebase.google.com" -> intent: "open_website", action: "open firebase.google.com"
- User command: "Launch Chrome" -> intent: "open_app", action: "open Chrome"
- User command: "What's the weather like in Paris?" -> intent: "search", action: "What's the weather like in Paris?"
- User command: "Tell me a fun fact" -> intent: "search", action: "Tell me a fun fact"
- User command: "call mom" -> intent: "call", action: "call mom"

Voice Command: {{{voiceCommand}}}

Based on the command, determine the intent and the action.
`,
});

const interpretVoiceCommandFlow = ai.defineFlow(
  {
    name: 'interpretVoiceCommandFlow',
    inputSchema: InterpretVoiceCommandInputSchema,
    outputSchema: InterpretVoiceCommandOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
