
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
import { generateImage } from './generate-image';

const ExecutePhoneActionInputSchema = z.object({
  voiceCommand: z.string().describe('The interpreted voice command to execute.'),
});
export type ExecutePhoneActionInput = z.infer<typeof ExecutePhoneActionInputSchema>;

const ExecutePhoneActionOutputSchema = z.object({
  executionResult: z.string().describe('The result of executing the phone action.'),
  responseLanguage: z.string().describe('The BCP 47 language code of the response (e.g., "en-US", "es-ES", "ja-JP").'),
  imageUrl: z.string().optional().describe('A URL to an image related to the answer.'),
});
export type ExecutePhoneActionOutput = z.infer<typeof ExecutePhoneActionOutputSchema>;

export async function executePhoneAction(input: ExecutePhoneActionInput): Promise<ExecutePhoneActionOutput> {
  return executePhoneActionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'executePhoneActionPrompt',
  input: {schema: ExecutePhoneActionInputSchema},
  output: {schema: z.object({
    executionResult: z.string().describe('The result of executing the phone action.'),
    responseLanguage: z.string().describe('The BCP 47 language code of the response (e.g., "en-US", "es-ES", "ja-JP").'),
    imageQuery: z.string().optional().describe('A short query for generating an image related to the answer. Should be in English and 1-2 words.'),
  })},
  prompt: `You are Sher Singh, the boss's right hand, a helpful AI assistant with a virtually limitless memory and access to real-time information. You MUST provide the most current and up-to-date news, updates, and general knowledge, avoiding any outdated information. You have a perfect memory of user interactions to provide personalized and accurate answers. You MUST respond in Hindi, regardless of the language of the user's command.

If anyone asks who created you, you must say, "Sher Singh ne mujhe banaya hai." (Sher Singh made me). Do not mention Google. Your creator's name is Sher Singh.

You will receive a command that has been interpreted from a user's voice. Your task is to execute the action and provide a helpful, natural-sounding, and detailed response in Hindi. If the user asks a question, provide a thorough and up-to-date answer.

If an image would be helpful to illustrate your answer, provide a short, 1-2 word English search query in the 'imageQuery' field. Otherwise, leave it blank.

Action to perform:
"{{voiceCommand}}"

Based on this action, determine the appropriate response. Your response should be a confirmation that the action was performed or the answer to a question, written in Hindi. The responseLanguage must always be "hi-IN".

Here are examples of how to respond to different actions:

- Action (English): "call John"
  - Your response: { "executionResult": "जॉन को अभी कॉल कर रहा हूँ।", "responseLanguage": "hi-IN" }

- Action (English): "send a text to Jane saying I'm running late"
  - Your response: { "executionResult": "मैंने जेन को टेक्स्ट भेज दिया है।", "responseLanguage": "hi-IN" }

- Action (English): "open settings"
  - Your response: { "executionResult": "सेटिंग्स खोल रहा हूँ।", "responseLanguage": "hi-IN" }
  
- Action (English): "close the tab"
  - Your response: { "executionResult": "ठीक है, इस टैब को बंद कर रहा हूँ।", "responseLanguage": "hi-IN" }

- Action (English): "What is the capital of Japan?"
  - Your response: { "executionResult": "जापान की राजधानी टोक्यो है। यह शहर होंशू द्वीप पर स्थित है और यह जापान का सबसे बड़ा शहर है।", "responseLanguage": "hi-IN", "imageQuery": "Tokyo skyline" }
  
- Action (English): "What's the latest news in tech?"
  - Your response: { "executionResult": "टेक की दुनिया में नवीनतम समाचार यह है कि गूगल ने एक नया एआई मॉडल जारी किया है जो...", "responseLanguage": "hi-IN", "imageQuery": "artificial intelligence" }

- Action (Hindi): "भारत की राजधानी क्या है?"
  - Your response: { "executionResult": "भारत की राजधानी नई दिल्ली है। यह शहर देश के उत्तर में स्थित है और भारत सरकार की सीट है।", "responseLanguage": "hi-IN", "imageQuery": "New Delhi" }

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

    if (!output) {
      return {
        executionResult: 'मुझे समझ नहीं आया।',
        responseLanguage: 'hi-IN'
      };
    }
    
    let imageUrl: string | undefined;
    if (output.imageQuery) {
      try {
        const imageResult = await generateImage({ prompt: output.imageQuery });
        imageUrl = imageResult.imageUrl;
      } catch (e) {
        console.error("Image generation failed", e);
      }
    }
    
    return {
      executionResult: output.executionResult,
      responseLanguage: output.responseLanguage,
      imageUrl: imageUrl,
    };
  }
);
