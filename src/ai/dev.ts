'use server';
import { config } from 'dotenv';
config();

import '@/ai/flows/interpret-voice-command.ts';
import '@/ai/flows/execute-phone-action.ts';
import '@/ai/flows/analyze-media.ts';
import '@/ai/flows/generate-image.ts';
import '@/ai/flows/generate-video.ts';
import '@/ai/flows/translate-text.ts';
