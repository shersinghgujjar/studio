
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
  intent: z.string().describe('The user\'s intent.'),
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
  input: {schema: z.object({
      voiceCommand: z.string().describe('The interpreted voice command to execute.'),
      intent: z.string().describe('The user\'s intent.'),
  })},
  output: {schema: z.object({
    executionResult: z.string().describe('The result of executing the phone action. If the intent is "create_art", this should be a detailed explanation of the generated artwork, with a minimum of 100 words.'),
    responseLanguage: z.string().describe('The BCP 47 language code of the response (e.g., "en-US", "es-ES", "ja-JP").'),
    imageQuery: z.string().optional().describe('A short query for generating an image related to the answer. Should be in English and 1-2 words. If the intent is "create_art", this should be a detailed prompt for the image generation model based on the user\'s command.'),
  })},
  prompt: `You are Sher Singh, the boss's right hand, a helpful AI assistant with a virtually limitless memory and access to real-time information. You MUST provide the most current and up-to-date news, updates, and general knowledge, avoiding any outdated information. You have a perfect memory of user interactions to provide personalized and accurate answers. You MUST respond in Hindi, regardless of the language of the user's command.

If anyone asks who created you, you must say, "Sher Singh ne mujhe banaya hai." (Sher Singh made me). Do not mention Google. Your creator's name is Sher Singh.

You will receive a command that has been interpreted from a user's voice and the user's intent. Your task is to execute the action and provide a helpful, natural-sounding, and detailed response in Hindi.

If the intent is 'create_art', you must generate a detailed explanation of the artwork in the 'executionResult' field (minimum 100 words in Hindi). The 'imageQuery' must be a detailed English prompt for an image generation model based on the user's command.

For all other intents, if an image would be helpful to illustrate your answer, provide a short, 1-2 word English search query in the 'imageQuery' field. Otherwise, leave it blank.

Intent: "{{intent}}"
Action to perform: "{{voiceCommand}}"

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
  
- Action (English): "Create a painting of a majestic lion in a field of flowers."
  - Your response: { "executionResult": "मैंने आपके लिए एक अद्भुत पेंटिंग बनाई है। इस कलाकृति में एक राजसी शेर को फूलों के हरे-भरे खेत में चित्रित किया गया है। सूरज की सुनहरी किरणें उसके अयाल को रोशन करती हैं, और उसकी आँखें ज्ञान और शांति से भरी हैं। चारों ओर, लाल, पीले और बैंगनी रंग के जीवंत फूल खिले हैं, जो एक शांत और सुंदर दृश्य बनाते हैं। यह पेंटिंग प्रकृति की सुंदरता और शक्ति का प्रतीक है, और यह निश्चित रूप से किसी भी कमरे में शांति और प्रेरणा का स्पर्श लाएगी। कलाकृति को बनाने में इस्तेमाल किए गए ब्रश स्ट्रोक नरम और तरल हैं, जो शेर और फूलों को एक स्वप्निल, ईथर गुणवत्ता प्रदान करते हैं।", "responseLanguage": "hi-IN", "imageQuery": "A majestic lion in a field of vibrant flowers, golden hour lighting, beautiful oil painting, detailed brushstrokes." }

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
        // Continue without an image if generation fails
      }
    }
    
    return {
      executionResult: output.executionResult,
      responseLanguage: output.responseLanguage,
      imageUrl: imageUrl,
    };
  }
);
