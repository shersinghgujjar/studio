'use client';

import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, LoaderCircle } from 'lucide-react';
import { interpretVoiceCommand } from '@/ai/flows/interpret-voice-command';
import { executePhoneAction } from '@/ai/flows/execute-phone-action';
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface CustomSpeechRecognition extends SpeechRecognition {}

const isBrowser = typeof window !== 'undefined';
const SpeechRecognition = isBrowser ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export default function IronAssistantPage() {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState("Initializing...");
  const [hasPermission, setHasPermission] = useState(false);

  const recognitionRef = useRef<CustomSpeechRecognition | null>(null);
  const isProcessingRef = useRef(isProcessing);
  isProcessingRef.current = isProcessing;

  const { toast } = useToast();

  const startListening = () => {
    if (recognitionRef.current && !isListening) {
      try {
        recognitionRef.current.start();
      } catch (error) {
        // console.warn("Could not start speech recognition:", error);
      }
    }
  };

  const stopListening = () => {
    if (recognitionRef.current && isListening) {
      try {
        recognitionRef.current.stop();
      } catch (error) {
        // console.warn("Could not stop speech recognition:", error);
      }
    }
  };

  const speak = (text: string, lang: string = 'en-US') => {
    if (!isBrowser || !window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 1.0;
    utterance.onend = () => {
      // Restart listening after the assistant finishes speaking
      if (!isProcessingRef.current) {
        startListening();
      }
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    if (!SpeechRecognition) {
      setFeedback("Browser not supported.");
      toast({
        title: "Browser not supported",
        description: "Your browser does not support the Web Speech API.",
        variant: "destructive",
      });
      return;
    }

    const initAssistant = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(track => track.stop());
        setHasPermission(true);

        const recognition = new SpeechRecognition() as CustomSpeechRecognition;
        recognition.continuous = false;
        recognition.interimResults = true;
        
        recognition.onstart = () => {
          setIsListening(true);
          if (!isProcessingRef.current) {
            setFeedback("Listening...");
          }
        };

        recognition.onend = () => {
          setIsListening(false);
          // Auto-restart if not processing. This handles cases where recognition stops on its own.
          if (!isProcessingRef.current) {
            startListening();
          }
        };

        recognition.onerror = (event) => {
          setIsListening(false);
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setHasPermission(false);
            setFeedback("Microphone access denied.");
          } else if (event.error !== 'no-speech') {
            console.error(`Speech Recognition Error: ${event.error}`);
          }
        };

        recognition.onresult = async (event) => {
          let finalTranscript = '';
          let interimTranscript = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalTranscript += event.results[i][0].transcript;
            } else {
              interimTranscript += event.results[i][0].transcript;
            }
          }

          setTranscript(transcript + interimTranscript);
          
          const command = finalTranscript.trim();
          if (command && !isProcessingRef.current) {
            stopListening();
            setIsProcessing(true);
            setFeedback("Thinking...");
            setTranscript(command);
            try {
              const interpreted = await interpretVoiceCommand({ voiceCommand: command });
              const result = await executePhoneAction({ voiceCommand: interpreted.action });
              setFeedback(result.executionResult);
              speak(result.executionResult, result.responseLanguage);
            } catch (error) {
              console.error("AI Action Error:", error);
              const errorMessage = "Sorry, I had trouble with that command.";
              setFeedback(errorMessage);
              speak(errorMessage);
            } finally {
              setIsProcessing(false);
              setTranscript('');
            }
          }
        };
        
        recognitionRef.current = recognition;
        speak("Hello! I am Chiku. I am ready to assist you.");
        startListening();

      } catch (error) {
        console.error("Microphone permission denied:", error);
        setHasPermission(false);
        setFeedback("Microphone access denied. Please enable it in your browser settings.");
        toast({
          title: "Microphone Access Denied",
          description: "Please enable microphone permissions to use the assistant.",
          variant: "destructive",
        });
      }
    };

    initAssistant();

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onstart = null;
        recognitionRef.current.onend = null;
        stopListening();
      }
      window.speechSynthesis.cancel();
    };
  }, []); // Run only once

  const getIndicatorIcon = () => {
    if (!hasPermission) return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
    if (isProcessing) return <LoaderCircle className="w-20 h-20 md:w-24 md:h-24 text-accent animate-spin" />;
    if (isListening) return <Mic className="w-20 h-20 md:w-24 md:h-24 text-accent" />;
    return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
  };

  return (
    <div className="flex flex-col items-center justify-center w-full min-h-screen bg-background text-foreground p-4 overflow-hidden">
      <div className="absolute top-8 text-center px-4">
        <h1 className="text-4xl md:text-5xl font-bold text-accent font-headline">Chiku</h1>
        <p className="text-lg text-foreground/80 mt-2">{feedback}</p>
      </div>

      <div className="relative flex items-center justify-center my-16">
        <div
          className={cn(
            "relative flex items-center justify-center w-48 h-48 md:w-64 md:h-64 rounded-full transition-all duration-300 ease-in-out",
            isListening ? "bg-accent/20" : "bg-primary/50",
          )}
        >
          <div className={cn("absolute inset-0 rounded-full", isListening && "animate-pulse-glow")}></div>
          <div className="absolute inset-2 rounded-full border-2 border-accent/50"></div>
          {getIndicatorIcon()}
        </div>
      </div>
      
      <div className="w-full max-w-2xl min-h-[6rem] text-center">
        <p className="text-2xl md:text-3xl font-light text-foreground/90 break-words">
          {transcript || <span className="text-foreground/50">...</span>}
        </p>
      </div>
    </div>
  );
}
