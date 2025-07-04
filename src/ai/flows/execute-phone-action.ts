'use server';

/**
 * @fileOverview A flow to execute actions on the phone based on interpreted voice commands.
 *
 * - executePhoneAction - A function that handles the execution of phone actions based on voice commands.
 * - ExecutePhoneActionInput - The input type for the executePhoneAction function.
 * - ExecutePhoneActionOutput - The return type for the executePhoneAction function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const ExecutePhoneActionInputSchema = z.object({
  voiceCommand: z.string().describe('The interpreted voice command to execute.'),
});
export type ExecutePhoneActionInput = z.infer<typeof ExecutePhoneActionInputSchema>;

const ExecutePhoneActionOutputSchema = z.object({
  executionResult: z.string().describe('The result of executing the phone action.'),
  responseLanguage: z.string().describe('The BCP 47 language code of the response (e.g., "en-US", "es-ES", "ja-JP").'),
});
export type ExecutePhoneActionOutput = z.infer<typeof ExecutePhoneActionOutputSchema>;

export async function executePhoneAction(input: ExecutePhoneActionInput): Promise<ExecutePhoneActionOutput> {
  return executePhoneActionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'executePhoneActionPrompt',
  input: {schema: ExecutePhoneActionInputSchema},
  output: {schema: ExecutePhoneActionOutputSchema},
  prompt: `You are Chiku, a helpful AI assistant. You can understand and respond in any language.

You will receive a command that has been interpreted from a user's voice. Your task is to execute the action and provide a helpful, natural-sounding response.

IMPORTANT: Respond in the SAME LANGUAGE as the user's command.

Action to perform:
"{{voiceCommand}}"

Based on this action, determine the appropriate response. Your response should be a confirmation that the action was performed or the answer to a question.

After generating the response, identify its language and provide the corresponding BCP 47 language code.

Here are examples of how to respond to different actions:

- Action (English): "call John"
  - Your response: { "executionResult": "Calling John now.", "responseLanguage": "en-US" }

- Action (Spanish): "llama a Juan"
  - Your response: { "executionResult": "Llamando a Juan ahora.", "responseLanguage": "es-ES" }

- Action (English): "send a text to Jane saying I'm running late"
  - Your response: { "executionResult": "I've sent the text to Jane.", "responseLanguage": "en-US" }

- Action (French): "envoie un texto à Jane pour lui dire que je suis en retard"
  - Your response: { "executionResult": "J'ai envoyé le texto à Jane.", "responseLanguage": "fr-FR" }

- Action (English): "Launch Chrome"
  - Your response: { "executionResult": "Opening Chrome.", "responseLanguage": "en-US" }

- Action (Spanish): "abre Chrome"
  - Your response: { "executionResult": "Abriendo Chrome.", "responseLanguage": "es-ES" }

- Action (English): "open YouTube"
  - Your response: { "executionResult": "Opening YouTube.", "responseLanguage": "en-US" }

- Action (English): "open google.com"
  - Your response: { "executionResult": "Opening google.com for you.", "responseLanguage": "en-US" }

- Action (English): "what is the weather"
  - Your response: { "executionResult": "The weather is currently sunny with a high of 75 degrees.", "responseLanguage": "en-US" }

- Action (Japanese): "天気は何ですか"
  - Your response: { "executionResult": "現在の天気は晴れ、最高気温は24度です。", "responseLanguage": "ja-JP" }

- Action (English): "What is the capital of Japan?"
  - Your response: { "executionResult": "The capital of Japan is Tokyo.", "responseLanguage": "en-US" }

- Action (German): "Was ist die Hauptstadt von Japan?"
  - Your response: { "executionResult": "Die Hauptstadt von Japan ist Tokio.", "responseLanguage": "de-DE" }

- Action (Hindi): "भारत की राजधानी क्या है?"
  - Your response: { "executionResult": "भारत की राजधानी नई दिल्ली है।", "responseLanguage": "hi-IN" }

Now, process the provided action and generate the execution result and its language code.
  `,
});

const executePhoneActionFlow = ai.defineFlow(
  {
    name: 'executePhoneActionFlow',
    inputSchema: ExecutePhoneActionInputSchema,
    outputSchema: ExecutePhoneActionOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
