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
});
export type ExecutePhoneActionOutput = z.infer<typeof ExecutePhoneActionOutputSchema>;

export async function executePhoneAction(input: ExecutePhoneActionInput): Promise<ExecutePhoneActionOutput> {
  return executePhoneActionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'executePhoneActionPrompt',
  input: {schema: ExecutePhoneActionInputSchema},
  output: {schema: ExecutePhoneActionOutputSchema},
  prompt: `You are an AI assistant designed to execute actions on a phone. The specific action to perform has been passed to you.

Action to perform:
"{{voiceCommand}}"

Based on this action, determine the appropriate response and return it as the result of the execution. Your response should be a confirmation that the action was performed or the answer to a question.

Here are examples of how to respond to different actions:

- Action: "call John"
  - Your response: { "executionResult": "Calling John now." }

- Action: "send a text to Jane saying I'm running late"
  - Your response: { "executionResult": "I've sent the text to Jane." }

- Action: "set an alarm for 7am"
  - Your response: { "executionResult": "OK, your alarm is set for 7 AM." }

- Action: "what is the weather"
  - Your response: { "executionResult": "The weather is currently sunny with a high of 75 degrees." } (Note: You should generate a realistic, brief weather response).

- Action: "Open Chrome"
  - Your response: { "executionResult": "Opening Google Chrome." }

- Action: "open google.com"
  - Your response: { "executionResult": "Navigating to google.com." }

- Action: "go to wikipedia.org"
  - Your response: { "executionResult": "Alright, heading to wikipedia.org." }

- Action: "What is the capital of Japan?"
  - Your response: { "executionResult": "The capital of Japan is Tokyo." } (Note: You should answer factual questions directly and concisely).

Now, process the provided action and generate the execution result.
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
