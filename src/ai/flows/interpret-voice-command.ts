
'use server';

/**
 * @fileOverview This file defines a Genkit flow for interpreting user voice commands.
 *
 * - interpretVoiceCommand - A function that takes voice input and returns the interpreted intent.
 * - InterpretVoiceCommandInput - The input type for the interpretVoicecommand function.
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
  intent: z.string().describe('The interpreted intent of the voice command. Examples: "create_art", "open_website", "open_youtube", "open_whatsapp", "open_dialer", "open_app", "search", "call", "text", "whatsapp_message", "open_settings", "emergency_call", "open_camera", "take_photo", "start_video_recording", "stop_video_recording", "open_video_recorder", "analyze_media", "close_tab", "switch_camera_front", "switch_camera_back", "create_study_video", "solve_problem", "make_notes", "analyze_topic", "generate_questions", "generate_document_answer", "translate_text".'),
  action: z.string().describe('The user command, which will be used to generate a response. This should generally be the original command from the user to preserve the language.'),
  url: z.string().optional().describe('If the intent is "open_website", this should be the full URL to open. Example: "https://www.google.com". Otherwise, this should be omitted.'),
  appName: z.string().optional().describe('If the intent is "open_app", this is the name of the app to open. Example: "Chrome"'),
  phoneNumber: z.string().optional().describe('If the intent is "call", this should be the phone number to dial. Example: "1234567890". Otherwise, this should be omitted.'),
  textToTranslate: z.string().optional().describe('If the intent is "translate_text", this is the text to be translated.'),
  targetLanguage: z.string().optional().describe('If the intent is "translate_text", this is the target language for the translation (e.g., "Spanish", "French", "Japanese").')
});
export type InterpretVoiceCommandOutput = z.infer<typeof InterpretVoiceCommandOutputSchema>;

export async function interpretVoiceCommand(input: InterpretVoiceCommandInput): Promise<InterpretVoiceCommandOutput> {
  return interpretVoiceCommandFlow(input);
}

const prompt = ai.definePrompt({
  name: 'interpretVoiceCommandPrompt',
  input: {schema: InterpretVoiceCommandInputSchema},
  output: {schema: InterpretVoiceCommandOutputSchema},
  prompt: `You are Sher Singh, the boss's right hand, an AI voice command interpreter for a mobile phone.

You will receive a voice command from the user and interpret it to determine their intent and the action to be performed. The 'action' should be the user's original command to preserve their language.

If the user wants to analyze a photo or video, the intent should be 'analyze_media'.
If the user wants to create a painting, drawing, artwork, or 3D model, the intent should be 'create_art'.
If the user asks for the answer to be written on paper, A4, or as a document, the intent is 'generate_document_answer'.
If the user asks to translate text, the intent is 'translate_text'. Extract the text to translate and the target language.

Educational Intents:
- "create_study_video": User wants to create a video about a study topic. Ex: "Make a video about photosynthesis", "Create a video explaining the pythagorean theorem".
- "solve_problem": User wants to solve an equation, numerical, or any academic problem. Ex: "Solve x^2 - 4 = 0", "Explain the chemical reaction between H2 and O2", "What is the capital of France?".
- "make_notes": User wants notes on a topic. Ex: "Make notes on the Mughal Empire", "Summarize the chapter on electricity".
- "analyze_topic": User wants analysis of a topic for an exam. Ex: "Analyze the importance of the French Revolution for the civil service exam".
- "generate_questions": User wants practice questions or a test paper. Ex: "Generate 5 questions on the topic of genetics", "Create a test paper for a 10th-grade physics exam".

Here are some examples:
- User command: "FM radio" -> intent: "search", action: "FM radio"
- User command: "open GPay" -> intent: "open_website", action: "open GPay", url: "https://pay.google.com"
- User command: "open PhonePe" -> intent: "open_website", action: "open PhonePe", url: "https://www.phonepe.com"
- User command: "open Paytm" -> intent: "open_website", action: "open Paytm", url: "https://paytm.com"
- User command: "open FamPay" -> intent: "open_website", action: "open FamPay", url: "https://www.fampay.in"
- User command: "open UPI" -> intent: "search", action: "UPI"
- User command: "open PayPal" -> intent: "open_website", action: "open PayPal", url: "https://www.paypal.com"
- User command: "open compass" -> intent: "search", action: "online compass"
- User command: "open contacts" -> intent: "open_website", action: "open contacts", url: "https://contacts.google.com"
- User command: "open file manager" -> intent: "open_website", action: "open file manager", url: "https://drive.google.com"
- User command: "open play store" -> intent: "open_website", action: "open play store", url: "https://play.google.com"
- User command: "open messages" -> intent: "open_website", action: "open messages", url: "https://messages.google.com"
- User command: "open calendar" -> intent: "open_website", action: "open calendar", url: "https://calendar.google.com"
- User command: "open chat gpt" -> intent: "open_website", action: "open chat gpt", url: "https://chat.openai.com"
- User command: "open build ai" -> intent: "open_website", action: "open build ai", url: "https://www.buildai.so"
- User command: "open meta ai" -> intent: "open_website", action: "open meta ai", url: "https://meta.ai"
- User command: "calculator" -> intent: "search", action: "calculator"
- User command: "translate hello to Spanish" -> intent: "translate_text", action: "translate hello to Spanish", textToTranslate: "hello", targetLanguage: "Spanish"
- User command: "how do you say 'how are you' in Japanese" -> intent: "translate_text", action: "how do you say 'how are you' in Japanese", textToTranslate: "how are you", targetLanguage: "Japanese"
- User command: "what is in this picture?" -> intent: "analyze_media", action: "what is in this picture?"
- User command: "summarize this video" -> intent: "analyze_media", action: "summarize this video"
- User command: "इस फोटो में क्या है?" -> intent: "analyze_media", action: "इस फोटो में क्या है?"
- User command: "Write the answer on A4 paper" -> intent: "generate_document_answer", action: "Write the answer on A4 paper"
- User command: "Give me the answer in a document" -> intent: "generate_document_answer", action: "Give me the answer in a document"
- User command: "Make a painting of a dragon." -> intent: "create_art", action: "Make a painting of a dragon."
- User command: "Create a 3D model of a futuristic city" -> intent: "create_art", action: "Create a 3D model of a futuristic city"
- User command: "एक महल की पेंटिंग बनाओ" -> intent: "create_art", action: "एक महल की पेंटिंग बनाओ"
- User command: "Can you open google.com for me?" -> intent: "open_website", action: "open google.com", url: "https://www.google.com"
- User command: "open google" -> intent: "open_website", action: "open google", url: "https://www.google.com"
- User command: "open gmail" -> intent: "open_website", action: "open gmail", url: "https://mail.google.com"
- User command: "open google maps" -> intent: "open_website", action: "open google maps", url: "https://maps.google.com"
- User command: "open snapchat" -> intent: "open_website", action: "open snapchat", url: "https://web.snapchat.com"
- User command: "open facebook" -> intent: "open_website", action: "open facebook", url: "https://www.facebook.com"
- User command: "open spotify" -> intent: "open_website", action: "open spotify", url: "https://open.spotify.com"
- User command: "open gemini" -> intent: "open_website", action: "open gemini", url: "https://gemini.google.com"
- User command: "open grok" -> intent: "open_website", action: "open grok", url: "https://grok.x.ai"
- User command: "go to firebase.google.com" -> intent: "open_website", action: "open firebase.google.com", url: "https://firebase.google.com"
- User command: "open youtube.com" -> intent: "open_website", action: "open youtube.com", url: "https://www.youtube.com"
- User command: "open youtube" -> intent: "open_youtube", action: "open youtube"
- User command: "open any website" -> intent: "search", action: "open any website"
- User command: "Launch Chrome" -> intent: "open_app", action: "Launch Chrome", appName: "Chrome"
- User command: "open Chrome" -> intent: "open_app", action: "open Chrome", appName: "Chrome"
- User command: "abre Chrome" -> intent: "open_app", action: "abre Chrome", appName: "Chrome"
- User command: "open YouTube" -> intent: "open_youtube", action: "open YouTube"
- User command: "start youtube" -> intent: "open_youtube", action: "start youtube"
- User command: "यूट्यूब खोलो" -> intent: "open_youtube", action: "यूट्यूब खोलो"
- User command: "open WhatsApp" -> intent: "open_whatsapp", action: "open WhatsApp"
- User command: "व्हाट्सएप खोलो" -> intent: "open_whatsapp", action: "व्हाट्सएप खोलो"
- User command: "open phone" -> intent: "open_dialer", action: "open phone"
- User command: "open dialer" -> intent: "open_dialer", action: "open dialer"
- User command: "फोन खोलो" -> intent: "open_dialer", action: "फोन खोलो"
- User command: "open any app" -> intent: "search", action: "open any app"
- User command: "What's the weather like in Paris?" -> intent: "search", action: "What's the weather like in Paris?"
- User command: "भारत की राजधानी क्या है?" -> intent: "search", action: "भारत की राजधानी क्या है?"
- User command: "Tell me a fun fact" -> intent: "search", action: "Tell me a fun fact"
- User command: "call mom" -> intent: "call", action: "call mom"
- User command: "call 9876543210" -> intent: "call", action: "call 9876543210", phoneNumber: "9876543210"
- User command: "llama a mamá" -> intent: "call", action: "llama a mamá"
- User command: "send a WhatsApp to Dad" -> intent: "whatsapp_message", action: "send a WhatsApp to Dad"
- User command: "Papa ko WhatsApp bhejo" -> intent: "whatsapp_message", action: "Papa ko WhatsApp bhejo"
- User command: "open settings" -> intent: "open_settings", action: "open settings"
- User command: "phone settings kholo" -> intent: "open_settings", action: "phone settings kholo"
- User command: "make an emergency call" -> intent: "emergency_call", action: "make an emergency call"
- User command: "call emergency services" -> intent: "emergency_call", action: "call emergency services"
- User command: "send a text to my wife" -> intent: "text", action: "send a text to my wife"
- User command: "open camera" -> intent: "open_camera", action: "open camera"
- User command: "कैमरा खोलो" -> intent: "open_camera", action: "कैमरा खोलो"
- User command: "take a photo" -> intent: "take_photo", action: "take a photo"
- User command: "click a picture" -> intent: "take_photo", action: "click a picture"
- User command: "फोटो खींचो" -> intent: "take_photo", action: "फोटो खींचो"
- User command: "record a video" -> intent: "start_video_recording", action: "record a video"
- User command: "start recording" -> intent: "start_video_recording", action: "start recording"
- User command: "shoot a video" -> intent: "start_video_recording", action: "shoot a video"
- User command: "वीडियो रिकॉर्ड करो" -> intent: "start_video_recording", action: "वीडियो रिकॉर्ड करो"
- User command: "stop recording" -> intent: "stop_video_recording", action: "stop recording"
- User command: "open video recorder" -> intent: "open_video_recorder", action: "open video recorder"
- User command: "close this tab" -> intent: "close_tab", action: "close this tab"
- User command: "close the window" -> intent: "close_tab", action: "close the window"
- User command: "close this" -> intent: "close_tab", action: "close this"
- User command: "इस टैब को बंद करो" -> intent: "close_tab", action: "इस टैब को बंद करो"
- User command: "switch to front camera" -> intent: "switch_camera_front", action: "switch to front camera"
- User command: "use front camera" -> intent: "switch_camera_front", action: "use front camera"
- User command: "switch to back camera" -> intent: "switch_camera_back", action: "use back camera"
- User command: "use back camera" -> intent: "switch_camera_back", action: "use back camera"

Voice Command: {{{voiceCommand}}}

Based on the command, determine the intent, action, and URL (if applicable).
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
