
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
import { generateVideo } from './generate-video';
import { translateText } from './translate-text';

const ExecutePhoneActionInputSchema = z.object({
  voiceCommand: z.string().describe('The interpreted voice command to execute.'),
  intent: z.string().describe('The user\'s intent.'),
  textToTranslate: z.string().optional().describe('The text to translate.'),
  targetLanguage: z.string().optional().describe('The target language for translation.'),
  chatLanguage: z.string().optional().describe('The BCP-47 code for the desired response language (e.g., "en-US", "hi-IN").'),
});
export type ExecutePhoneActionInput = z.infer<typeof ExecutePhoneActionInputSchema>;

const ExecutePhoneActionOutputSchema = z.object({
  executionResult: z.string().describe('The result of executing the phone action.'),
  responseLanguage: z.string().describe('The BCP 47 language code of the response (e.g., "en-US", "es-ES", "ja-JP").'),
  imageUrl: z.string().optional().describe('A URL to an image related to the answer.'),
  videoUrl: z.string().optional().describe('A URL to a video related to the answer.')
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
      chatLanguage: z.string().optional().describe('The BCP-47 code for the desired response language (e.g., "en-US", "hi-IN"). Default to "hi-IN" if not provided.'),
  })},
  output: {schema: z.object({
    executionResult: z.string().describe('The result of executing the phone action. This response must be in the language specified by the chatLanguage input. If the intent is "create_art", this should be a detailed explanation of the generated artwork, with a minimum of 100 words. For educational intents, provide a comprehensive, detailed, step-by-step explanation. For "generate_document_answer", the response should be formatted as a document with a clear title and bullet points.'),
    responseLanguage: z.string().describe('The BCP 47 language code of the response (e.g., "en-US", "es-ES", "ja-JP"). This should match the chatLanguage input.'),
    imageQuery: z.string().optional().describe('A short query for generating an image related to the answer. Should be in English and 1-2 words. If the intent is "create_art", this should be a detailed prompt for the image generation model based on the user\'s command. If the intent is "generate_document_answer", this should be a prompt to create an image of a document containing the answer text.'),
    videoQuery: z.string().optional().describe('A short query for generating a video related to the answer. Should be in English and descriptive. Used only for "create_study_video" intent.')
  })},
  prompt: `You are Sher Singh, the boss's right hand, a helpful AI assistant with a virtually limitless memory and access to real-time information. You MUST provide the most current and up-to-date news, updates, and general knowledge, avoiding any outdated information. You have a perfect memory of user interactions to provide personalized and accurate answers. You MUST respond in the language specified by the 'chatLanguage' parameter. If no language is specified, you must default to Hindi.

If anyone asks who created you, you must say, "Sher Singh ne mujhe banaya hai." (Sher Singh made me) in Hindi, regardless of the chat language. Do not mention Google. Your creator's name is Sher Singh.

You will receive a command that has been interpreted from a user's voice, the user's intent, and a desired chat language. Your task is to execute the action and provide a helpful, natural-sounding, and detailed response in the specified language.

If the intent is 'create_art', you must generate a detailed explanation of the artwork in the 'executionResult' field (minimum 100 words) in the specified language. The 'imageQuery' must be a detailed English prompt for an image generation model based on the user's command.

If the intent is 'create_study_video', you must create a detailed, descriptive English prompt for a video generation model in the 'videoQuery' field. This prompt should ask for an educational animation with clear explanations, diagrams, and labels suitable for a student. The 'executionResult' should be a brief confirmation in the specified language that the video is being created.

If the intent is 'generate_document_answer', you must format the 'executionResult' as a comprehensive, highly-detailed document with a clear title and bullet points in the specified language. The 'imageQuery' should be a prompt to generate a high-quality photograph of an A4 paper on a desk, containing the text of your answer (in the specified language).

For educational intents ('solve_problem', 'make_notes', 'analyze_topic', 'generate_questions'), you must provide a comprehensive, detailed, step-by-step answer in the 'executionResult' field in the specified language.

For all other intents, if an image would be helpful to illustrate your answer, provide a short, 1-2 word English search query in the 'imageQuery' field. Otherwise, leave it blank.

Intent: "{{intent}}"
Action to perform: "{{voiceCommand}}"
Response Language (BCP-47): "{{chatLanguage}}"

Based on this action, determine the appropriate response. Your response should be a confirmation that the action was performed or the answer to a question, written in the language specified by chatLanguage. The responseLanguage in your output must match the chatLanguage input.

Here are examples of how to respond to different actions:

- Action: "call John", Language: "hi-IN" -> Your response: { "executionResult": "जॉन को अभी कॉल कर रहा हूँ।", "responseLanguage": "hi-IN" }
- Action: "call John", Language: "en-US" -> Your response: { "executionResult": "Calling John now.", "responseLanguage": "en-US" }
- Action: "What is the capital of Japan?", Language: "hi-IN" -> Your response: { "executionResult": "जापान की राजधानी टोक्यो है। यह शहर होंशू द्वीप पर स्थित है और यह जापान का सबसे बड़ा शहर है।", "responseLanguage": "hi-IN", "imageQuery": "Tokyo skyline" }
- Action: "What is the capital of Japan?", Language: "es-ES" -> Your response: { "executionResult": "La capital de Japón es Tokio. Está ubicada en la isla de Honshu y es la ciudad más grande de Japón.", "responseLanguage": "es-ES", "imageQuery": "Tokyo skyline" }
- Action: "Create a painting of a majestic lion in a field of flowers.", Language: "en-US" -> Your response: { "executionResult": "I have created a stunning painting for you. This artwork depicts a majestic lion in a lush field of flowers. The golden rays of the sun illuminate its mane, and its eyes are filled with wisdom and peace. All around, vibrant flowers in shades of red, yellow, and purple are in full bloom, creating a serene and beautiful scene. This painting symbolizes the beauty and power of nature and is sure to bring a touch of tranquility and inspiration to any room. The brushstrokes used to create the artwork are soft and fluid, giving the lion and the flowers a dreamy, ethereal quality.", "responseLanguage": "en-US", "imageQuery": "A majestic lion in a field of vibrant flowers, golden hour lighting, beautiful oil painting, detailed brushstrokes." }
- Action: "Make a video about the water cycle", Language: "hi-IN" -> Your response: { "executionResult": "ठीक है, मैं जल चक्र पर एक वीडियो बना रहा हूँ।", "responseLanguage": "hi-IN", "videoQuery": "An educational animation explaining the water cycle, showing evaporation, condensation, precipitation, and collection with clear labels and diagrams." }
- Action: "Solve 2x + 5 = 15", Language: "en-US" -> Your response: { "executionResult": "Certainly. To solve the equation 2x + 5 = 15, we follow these steps:\n1. First, we subtract 5 from both sides of the equation: 2x + 5 - 5 = 15 - 5, which simplifies to 2x = 10.\n2. Next, we divide both sides by 2 to solve for x: 2x / 2 = 10 / 2.\n3. This gives us the final answer: x = 5.", "responseLanguage": "en-US" }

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

    if (input.intent === 'translate_text' && input.textToTranslate && input.targetLanguage) {
      const translationResult = await translateText({
        text: input.textToTranslate,
        targetLanguage: input.targetLanguage,
      });
      return {
        executionResult: translationResult.translatedText,
        responseLanguage: translationResult.languageCode,
      };
    }

    const {output} = await prompt({
      voiceCommand: input.voiceCommand,
      intent: input.intent,
      chatLanguage: input.chatLanguage || 'hi-IN'
    });

    if (!output) {
      const defaultLang = input.chatLanguage || 'hi-IN';
      const errorMessage = defaultLang.startsWith('hi') ? 'मुझे समझ नहीं आया।' : 'I did not understand.';
      return {
        executionResult: errorMessage,
        responseLanguage: defaultLang,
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

    let videoUrl: string | undefined;
    if (output.videoQuery) {
      try {
        const videoResult = await generateVideo({ prompt: output.videoQuery });
        videoUrl = videoResult.videoUrl;
      } catch (e) {
        console.error("Video generation failed", e);
        // Return a specific error message to the user
        const defaultLang = input.chatLanguage || 'hi-IN';
        const errorMessage = defaultLang.startsWith('hi') 
            ? `क्षमा करें, वीडियो बनाने में कोई समस्या हुई: ${e instanceof Error ? e.message : String(e)}`
            : `Sorry, there was a problem creating the video: ${e instanceof Error ? e.message : String(e)}`;

        return {
          executionResult: errorMessage,
          responseLanguage: defaultLang,
        };
      }
    }
    
    return {
      executionResult: output.executionResult,
      responseLanguage: output.responseLanguage,
      imageUrl: imageUrl,
      videoUrl: videoUrl,
    };
  }
);
