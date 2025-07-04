'use client';

import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, VolumeX } from 'lucide-react';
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
  const [feedback, setFeedback] = useState("Initializing Jarvis...");
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [isMuted, setIsMuted] = useState(false);

  const recognitionRef = useRef<CustomSpeechRecognition | null>(null);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const isProcessingRef = useRef(isProcessing);
  isProcessingRef.current = isProcessing;

  const { toast } = useToast();

  const speak = (text: string) => {
    if (!isBrowser || !window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1.0;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };
  
  const startListening = () => {
    if (recognitionRef.current && !isListening && !isMutedRef.current) {
        try {
            recognitionRef.current.start();
        } catch (e) {
            console.warn("Speech recognition could not be started.", e);
        }
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
        try {
            recognitionRef.current.stop();
        } catch (e) {
            console.warn("Speech recognition could not be stopped.", e);
        }
    }
  };

  useEffect(() => {
    if (!SpeechRecognition) {
      toast({
        title: "Browser not supported",
        description: "Your browser does not support the Web Speech API.",
        variant: "destructive",
      });
      return;
    }

    const recognition = new SpeechRecognition() as CustomSpeechRecognition;
    recognition.continuous = false; // Process one command at a time
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    
    recognition.onstart = () => {
      setIsListening(true);
      if (!isProcessingRef.current) {
        setFeedback("Listening...");
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      if (!isMutedRef.current && !isProcessingRef.current && hasPermission) {
        startListening();
      }
    };
    
    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setHasPermission(false);
        setFeedback("Microphone access denied. Please enable it in your browser settings.");
      } else if (event.error !== 'no-speech') {
        toast({
            title: "Speech Recognition Error",
            description: `Error: ${event.error}`,
            variant: "destructive",
        });
      }
    };

    recognition.onresult = async (event) => {
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        }
      }
      
      const command = finalTranscript.trim();
      if (command && !isProcessingRef.current) {
        stopListening();
        setIsProcessing(true);
        setFeedback("Processing command...");
        setTranscript(command);
        try {
          const interpreted = await interpretVoiceCommand({ voiceCommand: command });
          const understanding = `Understood: ${interpreted.intent}. Executing: ${interpreted.action}`;
          setFeedback(understanding);
          speak(understanding);

          const result = await executePhoneAction({ voiceCommand: interpreted.action });
          setFeedback(result.executionResult);
          speak(result.executionResult);
        } catch (error) {
          console.error("AI Action Error:", error);
          const errorMessage = "Sorry, I couldn't process that command.";
          setFeedback(errorMessage);
          speak(errorMessage);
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
        if (permissionStatus.state === 'granted') {
          speak("I am Jarvis. How can I help you?");
          startListening();
        } else if (permissionStatus.state === 'prompt') {
            setFeedback("Click the orb to grant microphone access.");
        } else {
            setFeedback("Microphone access denied.");
        }
        permissionStatus.onchange = () => {
          const isGranted = permissionStatus.state === 'granted';
          setHasPermission(isGranted);
          if (isGranted) startListening();
          else stopListening();
        };
      });
    }

    return () => {
        if(recognitionRef.current) {
            recognitionRef.current.onresult = null;
            recognitionRef.current.onerror = null;
            recognitionRef.current.onstart = null;
            recognitionRef.current.onend = null;
            stopListening();
        }
        window.speechSynthesis.cancel();
    }
  }, [hasPermission]);

  const handleToggleMute = () => {
    const nextMutedState = !isMuted;
    setIsMuted(nextMutedState);

    if (nextMutedState) {
      stopListening();
      setFeedback("Muted. Tap the orb to unmute.");
    } else {
       if (hasPermission) {
        startListening();
       } else if (hasPermission === false) {
          setFeedback("Microphone access is denied.");
          toast({ title: "Permission Required", description: "Cannot start listening without microphone permission.", variant: "destructive" });
       } else {
          startListening();
       }
    }
  };

  const getButtonIcon = () => {
      if (isMuted) return <VolumeX className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
      if (isProcessing) return <div className="w-20 h-20 md:w-24 md:h-24 border-4 border-accent/30 border-t-accent rounded-full animate-spin"></div>;
      if (isListening) return <Mic className="w-20 h-20 md:w-24 md:h-24 text-accent" />;
      return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
  }

  return (
    <div className="flex flex-col items-center justify-center w-full min-h-screen bg-background text-foreground p-4 overflow-hidden">
      <div className="absolute top-8 text-center px-4">
        <h1 className="text-4xl md:text-5xl font-bold text-accent font-headline">IronAssistant</h1>
        <p className="text-lg text-foreground/80 mt-2">{feedback}</p>
      </div>

      <div className="relative flex items-center justify-center my-16">
        <button
          onClick={handleToggleMute}
          disabled={hasPermission === null}
          className={cn(
            "relative flex items-center justify-center w-48 h-48 md:w-64 md:h-64 rounded-full transition-all duration-300 ease-in-out focus:outline-none focus:ring-4 focus:ring-accent/50 disabled:opacity-50 disabled:cursor-not-allowed",
            isListening && !isMuted ? "bg-accent/20" : "bg-primary/50",
          )}
          aria-label={isMuted ? 'Unmute' : 'Mute'}
        >
          <div className={cn(
            "absolute inset-0 rounded-full",
            isListening && !isMuted && "animate-pulse-glow"
          )}></div>
          <div className="absolute inset-2 rounded-full border-2 border-accent/50"></div>
          {getButtonIcon()}
        </button>
      </div>
      
      <div className="w-full max-w-2xl min-h-[6rem] text-center">
        <p className="text-2xl md:text-3xl font-light text-foreground/90 break-words">{transcript || <span className="text-foreground/50">&nbsp;</span>}</p>
      </div>
    </div>
  );
}
