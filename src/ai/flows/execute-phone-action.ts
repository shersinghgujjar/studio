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
  prompt: `You are an AI assistant designed to execute actions on a phone based on voice commands.

  The user has given the following voice command:
  {{voiceCommand}}

  Based on this command, determine the appropriate action to take on the phone and return the result of the execution.

  For example, if the command is "Call John", you should initiate a phone call to John and return a message indicating that the call has been initiated.
  If the command is "Send a text to Jane saying I'm running late", you should send a text message to Jane with the specified message and return a message indicating that the text has been sent.
  If the command is "Set an alarm for 7am", set the alarm for 7 am and return a message indicating that the alarm has been set.
  If the command is "what is the weather", return the weather for the users location and indicate that you have done so.
  If the command is "Open Chrome", open the Chrome application.

  Return the execution result in the following format:
  { "executionResult": "The result of executing the phone action" }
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
