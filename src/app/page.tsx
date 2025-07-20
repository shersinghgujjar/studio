'use client';

import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, LoaderCircle, Zap, ZapOff } from 'lucide-react';
import { interpretVoiceCommand } from '@/ai/flows/interpret-voice-command';
import { executePhoneAction } from '@/ai/flows/execute-phone-action';
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface CustomSpeechRecognition extends SpeechRecognition {}
interface WakeLockSentinel extends EventTarget {
  release(): Promise<void>;
  readonly released: boolean;
  type: 'screen';
}

const isBrowser = typeof window !== 'undefined';
const SpeechRecognition = isBrowser ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export default function IronAssistantPage() {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState("शुरू हो रहा है...");
  const [hasPermission, setHasPermission] = useState(false);
  const [wakeLock, setWakeLock] = useState<WakeLockSentinel | null>(null);

  const recognitionRef = useRef<CustomSpeechRecognition | null>(null);
  const isProcessingRef = useRef(isProcessing);
  isProcessingRef.current = isProcessing;

  const { toast } = useToast();

  const requestWakeLock = async () => {
    if ('wakeLock' in navigator) {
      try {
        const lock = await (navigator as any).wakeLock.request('screen');
        setWakeLock(lock);
        lock.addEventListener('release', () => {
          setWakeLock(null);
        });
        // console.log('Screen Wake Lock is active.');
      } catch (err: any) {
        console.error(`${err.name}, ${err.message}`);
      }
    }
  };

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

  const speak = (text: string, lang: string = 'hi-IN') => {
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
      setFeedback("ब्राउज़र समर्थित नहीं है।");
      toast({
        title: "ब्राउज़र समर्थित नहीं है",
        description: "आपका ब्राउज़र वेब स्पीच एपीआई का समर्थन नहीं करता है।",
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
            setFeedback("सुन रहा हूँ...");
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
            setFeedback("माइक्रोफ़ोन एक्सेस अस्वीकृत।");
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
            setFeedback("सोच रहा हूँ...");
            setTranscript(command);
            try {
              const interpreted = await interpretVoiceCommand({ voiceCommand: command });

              if (interpreted.intent === 'open_website' && interpreted.url) {
                window.open(interpreted.url, '_blank');
              }
              
              const result = await executePhoneAction({ voiceCommand: interpreted.action });
              setFeedback(result.executionResult);
              speak(result.executionResult, result.responseLanguage);
            } catch (error) {
              console.error("AI Action Error:", error);
              const errorMessage = "क्षमा करें, मुझे उस कमांड में समस्या हुई।";
              setFeedback(errorMessage);
              speak(errorMessage, 'hi-IN');
            } finally {
              setIsProcessing(false);
              setTranscript('');
            }
          }
        };
        
        recognitionRef.current = recognition;
        speak("नमस्ते! मैं चीकू हूँ। मैं आपकी सहायता के लिए तैयार हूँ।", 'hi-IN');
        startListening();
        await requestWakeLock();

      } catch (error) {
        console.error("Microphone permission denied:", error);
        setHasPermission(false);
        setFeedback("माइक्रोफ़ोन का उपयोग अस्वीकार कर दिया गया। कृपया अपनी ब्राउज़र सेटिंग में इसे सक्षम करें।");
        toast({
          title: "माइक्रोफ़ोन एक्सेस अस्वीकृत",
          description: "सहायक का उपयोग करने के लिए कृपया माइक्रोफ़ोन अनुमतियों को सक्षम करें।",
          variant: "destructive",
        });
      }
    };

    initAssistant();

    const handleVisibilityChange = () => {
      if (wakeLock !== null && document.visibilityState === 'visible') {
        requestWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleVisibilityChange);

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onstart = null;
        recognitionRef.current.onend = null;
        stopListening();
      }
      if (wakeLock) {
        wakeLock.release();
      }
      window.speechSynthesis.cancel();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleVisibilityChange);
    };
  }, []); // Run only once

  const getIndicatorIcon = () => {
    if (!hasPermission) return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
    if (isProcessing) return <LoaderCircle className="w-20 h-20 md:w-24 md:h-24 text-accent animate-spin" />;
    if (isListening) return <Mic className="w-20 h-20 md:w-24 md:h-24 text-accent" />;
    return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
  };

  const getWakeLockStatus = () => {
    if (wakeLock) {
      return (
        <div className="flex items-center gap-2 text-green-400">
          <Zap className="w-4 h-4" />
          <span>स्क्रीन चालू रहेगी</span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2 text-foreground/60">
        <ZapOff className="w-4 h-4" />
        <span>स्क्रीन बंद हो सकती है</span>
      </div>
    );
  }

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

      <div className="absolute bottom-8 text-sm">
        {getWakeLockStatus()}
      </div>
    </div>
  );
}
