'use client';

import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, LoaderCircle, Camera, Video, Square, CircleDot } from 'lucide-react';
import { interpretVoiceCommand } from '@/ai/flows/interpret-voice-command';
import { executePhoneAction } from '@/ai/flows/execute-phone-action';
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import Image from 'next/image';

interface CustomSpeechRecognition extends SpeechRecognition {}

const isBrowser = typeof window !== 'undefined';
const SpeechRecognition = isBrowser ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export default function IronAssistantPage() {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState("शुरू करने के लिए क्लिक करें");
  const [detailedAnswer, setDetailedAnswer] = useState('');
  const [micPermission, setMicPermission] = useState<boolean | null>(null);
  const [cameraPermission, setCameraPermission] = useState<boolean | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [showVideoRecorder, setShowVideoRecorder] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedVideo, setRecordedVideo] = useState<string | null>(null);

  const recognitionRef = useRef<CustomSpeechRecognition | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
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
  
  const speak = (text: string, lang: string = 'hi-IN') => {
    if (!isBrowser || !window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 1.0;
    utterance.onend = () => {
      // Restart listening after a 5 second delay after the assistant finishes speaking
      setTimeout(() => {
        if (!isProcessingRef.current && !showCamera && !showVideoRecorder) {
          startListening();
        }
      }, 5000);
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  const cleanupMedia = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.ondataavailable = null;
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current = null;
    }
    recordedChunksRef.current = [];
  }

  const handleOpenCamera = async () => {
    cleanupMedia();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      setCameraPermission(true);
      setShowCamera(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      speak("कैमरा खुल गया है।", 'hi-IN');
      stopListening();
    } catch (error) {
      console.error('Error accessing camera:', error);
      setCameraPermission(false);
      speak("मैं कैमरे तक नहीं पहुँच सकता। कृपया अनुमति सक्षम करें।", 'hi-IN');
      toast({
        variant: 'destructive',
        title: 'Camera Access Denied',
        description: 'Please enable camera permissions in your browser settings.',
      });
    }
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (video) {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUri = canvas.toDataURL('image/jpeg');
      setCapturedImage(dataUri);
      setShowCamera(false);
      cleanupMedia();
      speak("मैंने फोटो ले ली है।", 'hi-IN');
    }
  };

  const handleOpenVideoRecorder = async () => {
    cleanupMedia();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setCameraPermission(true);
      setShowVideoRecorder(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      mediaRecorderRef.current = new MediaRecorder(stream);
      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };
      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedVideo(url);
        setShowVideoRecorder(false);
        cleanupMedia();
        speak("वीडियो रिकॉर्ड हो गया है।", 'hi-IN');
      };
      speak("वीडियो रिकॉर्डर तैयार है।", 'hi-IN');
      stopListening();
    } catch (error) {
      console.error('Error accessing media devices:', error);
      setCameraPermission(false);
      speak("मैं कैमरे या माइक्रोफ़ोन तक नहीं पहुँच सकता। कृपया अनुमति सक्षम करें।", 'hi-IN');
      toast({
        variant: 'destructive',
        title: 'Media Access Denied',
        description: 'Please enable camera and microphone permissions.',
      });
    }
  };

  const handleStartRecording = () => {
    if (mediaRecorderRef.current) {
      recordedChunksRef.current = [];
      mediaRecorderRef.current.start();
      setIsRecording(true);
      speak("रिकॉर्डिंग शुरू।", 'hi-IN');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const initAssistant = async () => {
    if (!SpeechRecognition) {
      setFeedback("ब्राउज़र समर्थित नहीं है।");
      toast({
        title: "ब्राउज़र समर्थित नहीं है",
        description: "आपका ब्राउज़र वेब स्पीच एपीआई का समर्थन नहीं करता है।",
        variant: "destructive",
      });
      setMicPermission(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      setMicPermission(true);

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
        if (!isProcessingRef.current && !showCamera && !showVideoRecorder && !window.speechSynthesis.speaking) {
          startListening();
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicPermission(false);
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
            
            setCapturedImage(null);
            setRecordedVideo(null);

            if (interpreted.intent === 'open_website' && interpreted.url) {
              window.open(interpreted.url, '_blank');
            } else if (interpreted.intent === 'open_camera') {
                handleOpenCamera();
                setIsProcessing(false);
                setTranscript('');
                return;
            } else if (interpreted.intent === 'open_video_recorder') {
                handleOpenVideoRecorder();
                setIsProcessing(false);
                setTranscript('');
                return;
            } else if (interpreted.intent === 'open_youtube') {
                window.open('https://www.youtube.com', '_blank');
            } else if (interpreted.intent === 'open_whatsapp') {
                window.open('https://web.whatsapp.com/', '_blank');
            }
            
            const result = await executePhoneAction({ voiceCommand: interpreted.action });
            setDetailedAnswer(result.executionResult);
            speak(result.executionResult, result.responseLanguage);

          } catch (error) {
            console.error("AI Action Error:", error);
            const errorMessage = "क्षमा करें, मुझे उस कमांड में समस्या हुई।";
            setDetailedAnswer(errorMessage);
            speak(errorMessage, 'hi-IN');
          } finally {
            setIsProcessing(false);
            setTranscript('');
            // The 'speak' function's onend will handle restarting the listening
          }
        }
      };
      
      recognitionRef.current = recognition;
      speak("नमस्ते बॉस, मैं शेर सिंह। मैं आपकी सेवा के लिए तैयार हूँ।", 'hi-IN');

    } catch (error) {
      console.error("Microphone permission error:", error);
      setMicPermission(false);
      setFeedback("माइक्रोफ़ोन का उपयोग अस्वीकार कर दिया गया।");
      toast({
        title: "माइक्रोफ़ोन एक्सेस अस्वीकृत",
        description: "सहायक का उपयोग करने के लिए कृपया माइक्रोफ़ोन अनुमतियों को सक्षम करें।",
        variant: "destructive",
      });
    }
  };

  useEffect(() => {
    if (isBrowser && navigator.permissions) {
      navigator.permissions.query({ name: 'microphone' as PermissionName }).then((permissionStatus) => {
        if (permissionStatus.state === 'granted') {
          initAssistant();
        } else {
          setMicPermission(false);
        }
        permissionStatus.onchange = () => {
          if (permissionStatus.state === 'granted') {
            initAssistant();
          } else {
            setMicPermission(false);
          }
        };
      });
    } else {
      setMicPermission(false);
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onstart = null;
        recognitionRef.current.onend = null;
        stopListening();
      }
      window.speechSynthesis.cancel();
      cleanupMedia();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getIndicatorIcon = () => {
    if (micPermission === false) return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
    if (isProcessing) return <LoaderCircle className="w-20 h-20 md:w-24 md:h-24 text-accent animate-spin" />;
    if (isRecording) return <CircleDot className="w-20 h-20 md:w-24 md:h-24 text-red-500 animate-pulse" />;
    if (isListening) return <Mic className="w-20 h-20 md:w-24 md:h-24 text-accent" />;
    return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
  };

  const renderMainContent = () => {
    if (showCamera) {
      return (
        <div className="w-full max-w-2xl flex flex-col items-center gap-4">
          <Card className="w-full bg-card/80 backdrop-blur-sm border-accent/30 shadow-lg animate-in fade-in-50">
            <CardContent className="p-2">
              <video ref={videoRef} className="w-full aspect-video rounded-md" autoPlay muted playsInline />
            </CardContent>
          </Card>
          <Button onClick={handleCapturePhoto} size="lg">
            <Camera className="mr-2 h-5 w-5" />
            फोटो खींचें
          </Button>
        </div>
      );
    }

    if (showVideoRecorder) {
      return (
        <div className="w-full max-w-2xl flex flex-col items-center gap-4">
          <Card className="w-full bg-card/80 backdrop-blur-sm border-accent/30 shadow-lg animate-in fade-in-50">
            <CardContent className="p-2">
              <video ref={videoRef} className="w-full aspect-video rounded-md" autoPlay muted playsInline />
            </CardContent>
          </Card>
          <Button onClick={isRecording ? handleStopRecording : handleStartRecording} size="lg" variant={isRecording ? 'destructive' : 'default'}>
            {isRecording ? <Square className="mr-2 h-5 w-5" /> : <Video className="mr-2 h-5 w-5" />}
            {isRecording ? 'रिकॉर्डिंग रोकें' : 'रिकॉर्डिंग शुरू करें'}
          </Button>
        </div>
      );
    }
    
    if (recordedVideo) {
      return (
        <Card className="bg-card/80 backdrop-blur-sm border-accent/30 shadow-lg animate-in fade-in-50 slide-in-from-bottom-5 w-full max-w-2xl">
          <CardContent className="p-4 md:p-6 text-left">
              <p className="text-base md:text-lg text-card-foreground mb-4">वीडियो रिकॉर्ड हो गया है।</p>
              <video src={recordedVideo} controls className="w-full rounded-md" />
          </CardContent>
        </Card>
      );
    }

    if (capturedImage) {
      return (
        <Card className="bg-card/80 backdrop-blur-sm border-accent/30 shadow-lg animate-in fade-in-50 slide-in-from-bottom-5 w-full max-w-2xl">
          <CardContent className="p-4 md:p-6 text-left">
              <p className="text-base md:text-lg text-card-foreground mb-4">मैंने फोटो ले ली है।</p>
              <Image src={capturedImage} alt="Captured image" width={600} height={450} className="rounded-md" />
          </CardContent>
        </Card>
      );
    }
    
    if (detailedAnswer) {
      return (
        <Card className="bg-card/80 backdrop-blur-sm border-accent/30 shadow-lg animate-in fade-in-50 slide-in-from-bottom-5 w-full max-w-2xl">
          <CardContent className="p-4 md:p-6 text-left">
            <p className="text-base md:text-lg text-card-foreground">{detailedAnswer}</p>
          </CardContent>
        </Card>
      );
    }
    
    return null;
  }

  if (micPermission === null) {
    return (
       <div className="flex flex-col items-center justify-center w-full min-h-screen bg-background text-foreground p-4 overflow-hidden">
        <LoaderCircle className="w-24 h-24 text-accent animate-spin" />
       </div>
    )
  }

  if (micPermission === false) {
    return (
      <div className="flex flex-col items-center justify-center w-full min-h-screen bg-background text-foreground p-4 overflow-hidden">
        <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-bold text-accent font-headline">Sher Singh</h1>
            <p className="text-lg text-foreground/80 mt-2 mb-8">सहायक का उपयोग करने के लिए कृपया माइक्रोफ़ोन की अनुमति दें</p>
            <Button onClick={initAssistant} size="lg">
                <Mic className="mr-2 h-5 w-5" />
                माइक्रोफ़ोन सक्षम करें
            </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center w-full min-h-screen bg-background text-foreground p-4 overflow-hidden">
      <div className="absolute top-8 text-center px-4">
        <h1 className="text-4xl md:text-5xl font-bold text-accent font-headline">Sher Singh</h1>
        <p className="text-lg text-foreground/80 mt-2">{isProcessing ? 'सोच रहा हूँ...' : (isListening ? 'सुन रहा हूँ...' : (isRecording ? 'रिकॉर्डिंग...' : 'शुरू करने के लिए बोलें'))}</p>
      </div>

      {!showCamera && !showVideoRecorder && (
        <div className="relative flex items-center justify-center my-16">
          <div
            className={cn(
              "relative flex items-center justify-center w-48 h-48 md:w-64 md:h-64 rounded-full transition-all duration-300 ease-in-out",
              isListening || isRecording ? "bg-accent/20" : "bg-primary/50",
            )}
          >
            <div className={cn("absolute inset-0 rounded-full", (isListening || isRecording) && "animate-pulse-glow")}></div>
            <div className="absolute inset-2 rounded-full border-2 border-accent/50"></div>
            {getIndicatorIcon()}
          </div>
        </div>
      )}
      
      <div className="w-full max-w-2xl min-h-[6rem] flex flex-col items-center text-center px-4 mt-8">
        {!showCamera && !showVideoRecorder && (
          <p className="text-2xl md:text-3xl font-light text-foreground/90 break-words mb-8">
            {transcript || <span className="text-foreground/50">...</span>}
          </p>
        )}
        
        {renderMainContent()}

      </div>
    </div>
  );
}
