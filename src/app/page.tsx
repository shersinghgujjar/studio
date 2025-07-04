'use client';

import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { interpretVoiceCommand } from '@/ai/flows/interpret-voice-command';
import { executePhoneAction } from '@/ai/flows/execute-phone-action';
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

// Define the type for the SpeechRecognition object
interface CustomSpeechRecognition extends SpeechRecognition {}

// Check if window is defined for SSR safety
const isBrowser = typeof window !== 'undefined';
const SpeechRecognition = isBrowser ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export default function IronAssistantPage() {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState("I am Jarvis. How can I help you?");
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);

  const recognitionRef = useRef<CustomSpeechRecognition | null>(null);
  const { toast } = useToast();

  const speak = (text: string) => {
    if (!isBrowser || !window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1.0;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    const greetingTimeout = setTimeout(() => {
        speak("I am Jarvis. How can I help you?");
    }, 500);

    if (!SpeechRecognition) {
      toast({
        title: "Browser not supported",
        description: "Your browser does not support the Web Speech API. Please use Chrome or another supported browser.",
        variant: "destructive",
      });
      return;
    }

    const recognition = new SpeechRecognition() as CustomSpeechRecognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    
    recognition.onstart = () => {
      setIsListening(true);
      setFeedback("Listening...");
    };

    recognition.onend = () => {
      setIsListening(false);
      if(!isProcessing && !transcript) {
        setFeedback("Tap the orb to speak.");
      }
    };
    
    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setHasPermission(false);
        setFeedback("Microphone access denied. Please enable it in your browser settings.");
        toast({
            title: "Permission Denied",
            description: "Microphone access is required for voice commands.",
            variant: "destructive",
        });
      } else {
        toast({
            title: "Speech Recognition Error",
            description: `Error: ${event.error}`,
            variant: "destructive",
        });
      }
      setIsListening(false);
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
      
      const currentTranscript = (finalTranscript + interimTranscript).trim();
      setTranscript(currentTranscript);
      
      if (finalTranscript.trim()) {
        recognition.stop();
        setIsProcessing(true);
        setFeedback("Processing command...");
        setTranscript(finalTranscript.trim());
        try {
          const interpreted = await interpretVoiceCommand({ voiceCommand: finalTranscript.trim() });
          const understanding = `Understood: ${interpreted.intent}. Executing action: ${interpreted.action}`;
          setFeedback(understanding);
          speak(understanding);

          const result = await executePhoneAction({ voiceCommand: interpreted.action });
          setFeedback(result.executionResult);
          speak(result.executionResult);
        } catch (error) {
          console.error("AI Action Error:", error);
          const errorMessage = "I'm sorry, I couldn't process that command.";
          setFeedback(errorMessage);
          speak(errorMessage);
           toast({
            title: "AI Error",
            description: "Failed to execute the command.",
            variant: "destructive",
          });
        } finally {
          setIsProcessing(false);
          setTranscript('');
        }
      }
    };

    recognitionRef.current = recognition;

    if(navigator.permissions) {
      navigator.permissions.query({ name: 'microphone' as PermissionName }).then(permissionStatus => {
        setHasPermission(permissionStatus.state === 'granted');
        permissionStatus.onchange = () => {
          setHasPermission(permissionStatus.state === 'granted');
        };
      });
    }

    return () => {
      clearTimeout(greetingTimeout);
      if(recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onstart = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      }
      window.speechSynthesis.cancel();
    }
  }, []);

  const handleToggleListening = () => {
    if (isProcessing) return;

    if (isListening) {
      recognitionRef.current?.stop();
    } else {
        if(hasPermission === false) {
             setFeedback("Microphone access is denied. Please enable it in browser settings.");
             toast({
                title: "Permission Required",
                description: "Cannot start listening without microphone permission.",
                variant: "destructive"
             });
             return;
        }
       setTranscript('');
       setFeedback('Listening...');
       recognitionRef.current?.start();
    }
  };

  return (
    <div className="flex flex-col items-center justify-center w-full min-h-screen bg-background text-foreground p-4 overflow-hidden">
      <div className="absolute top-8 text-center px-4">
        <h1 className="text-4xl md:text-5xl font-bold text-accent font-headline">IronAssistant</h1>
        <p className="text-lg text-foreground/80 mt-2">{feedback}</p>
      </div>

      <div className="relative flex items-center justify-center my-16">
        <button
          onClick={handleToggleListening}
          disabled={isProcessing}
          className={cn(
            "relative flex items-center justify-center w-48 h-48 md:w-64 md:h-64 rounded-full transition-all duration-300 ease-in-out focus:outline-none focus:ring-4 focus:ring-accent/50 disabled:opacity-50 disabled:cursor-not-allowed",
            isListening ? "bg-accent/20" : "bg-primary/50",
          )}
          aria-label={isListening ? 'Stop listening' : 'Start listening'}
        >
          <div className={cn(
            "absolute inset-0 rounded-full",
            isListening && "animate-pulse-glow"
          )}></div>
          <div className="absolute inset-2 rounded-full border-2 border-accent/50"></div>
          
          {isListening ? (
             <Mic className="w-20 h-20 md:w-24 md:h-24 text-accent" />
          ) : (
            isProcessing ? 
              <div className="w-20 h-20 md:w-24 md:h-24 border-4 border-accent/30 border-t-accent rounded-full animate-spin"></div>
              :
              <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />
          )}
        </button>
      </div>
      
      <div className="w-full max-w-2xl min-h-[6rem] text-center">
        <p className="text-2xl md:text-3xl font-light text-foreground/90 break-words">{transcript || <span className="text-foreground/50">&nbsp;</span>}</p>
      </div>
    </div>
  );
}
