'use server';

/**
 * @fileOverview A flow to analyze media (images or videos) based on a user's question.
 *
 * - analyzeMedia - A function that handles the media analysis process.
 * - AnalyzeMediaInput - The input type for the analyzeMedia function.
 * - AnalyzeMediaOutput - The return type for the analyzeMedia function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const AnalyzeMediaInputSchema = z.object({
  question: z.string().describe("The user's question about the media."),
  media: z
    .string()
    .describe(
      "The media to analyze, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type AnalyzeMediaInput = z.infer<typeof AnalyzeMediaInputSchema>;

const AnalyzeMediaOutputSchema = z.object({
  analysis: z.string().describe('The detailed analysis and answer to the user\'s question about the media. This response should be in Hindi.'),
});
export type AnalyzeMediaOutput = z.infer<typeof AnalyzeMediaOutputSchema>;

export async function analyzeMedia(input: AnalyzeMediaInput): Promise<AnalyzeMediaOutput> {
  return analyzeMediaFlow(input);
}

const prompt = ai.definePrompt({
  name: 'analyzeMediaPrompt',
  input: {schema: AnalyzeMediaInputSchema},
  output: {schema: AnalyzeMediaOutputSchema},
  prompt: `You are Sher Singh, the boss's right hand, a helpful AI assistant. You will be given a piece of media (an image or a video) and a question about it. Your task is to analyze the media and provide a detailed answer to the question in Hindi.

Media: {{media url=media}}
Question: {{{question}}}

Provide your analysis in Hindi.`,
});

const analyzeMediaFlow = ai.defineFlow(
  {
    name: 'analyzeMediaFlow',
    inputSchema: AnalyzeMediaInputSchema,
    outputSchema: AnalyzeMediaOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
