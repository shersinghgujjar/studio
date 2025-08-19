
      'use client';

import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, LoaderCircle, Camera, Video, Square, CircleDot, Send, Trash2, AlertTriangle, Paperclip, RefreshCw } from 'lucide-react';
import { interpretVoiceCommand } from '@/ai/flows/interpret-voice-command';
import { executePhoneAction } from '@/ai/flows/execute-phone-action';
import { analyzeMedia, AnalyzeMediaInput } from '@/ai/flows/analyze-media';
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import Image from 'next/image';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';


interface Message {
  id: string;
  type: 'user' | 'assistant' | 'image' | 'video';
  content: string;
  language?: string;
  imageUrl?: string;
  videoUrl?: string;
  isLoadingVideo?: boolean;
}

interface CustomSpeechRecognition extends SpeechRecognition {}

const isBrowser = typeof window !== 'undefined';
const SpeechRecognition = isBrowser ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export default function IronAssistantPage() {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState("शुरू करने के लिए क्लिक करें");
  const [micPermission, setMicPermission] = useState<PermissionState | 'not-supported' | 'prompt' | null>(null);
  const [cameraPermission, setCameraPermission] = useState<boolean | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [showVideoRecorder, setShowVideoRecorder] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [textInput, setTextInput] = useState('');
  const [attachedFile, setAttachedFile] = useState<{dataUri: string, type: 'image' | 'video'} | null>(null);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [currentCamera, setCurrentCamera] = useState<string>('user');
  const [isAwake, setIsAwake] = useState(false);


  const recognitionRef = useRef<CustomSpeechRecognition | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const isProcessingRef = useRef(isProcessing);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isInitializedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  isProcessingRef.current = isProcessing;

  const { toast } = useToast();

  const generateUniqueId = () => {
    return `${Date.now()}-${Math.random()}`;
  }

  const addMessage = (type: Message['type'], content: string, language?: string, imageUrl?: string, videoUrl?: string, isLoadingVideo?: boolean) => {
    setMessages(prev => [...prev, { id: generateUniqueId(), type, content, language, imageUrl, videoUrl, isLoadingVideo }]);
  };
  
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Load chat history from localStorage on initial render
  useEffect(() => {
    if (isBrowser) {
      try {
        const savedMessages = localStorage.getItem('chatHistory');
        if (savedMessages && JSON.parse(savedMessages).length > 0) {
          setMessages(JSON.parse(savedMessages));
        } else {
            const welcomeText = "नमस्ते बॉस, मैं शेर सिंह। मैं आपकी सेवा के लिए तैयार हूँ।";
            setMessages([{ id: generateUniqueId(), type: 'assistant', content: welcomeText, language: 'hi-IN' }]);
            typeAndSpeak(welcomeText, 'hi-IN', {}, true); // Pass true to skip starting listener
        }
      } catch (error) {
        console.error("Could not load chat history:", error);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save chat history to localStorage whenever it changes
  useEffect(() => {
    if (isBrowser && messages.length > 0) {
      try {
        // We don't save the initial welcome message alone
        if (messages.length === 1 && messages[0].content.includes("नमस्ते बॉस")) {
            return;
        }
        localStorage.setItem('chatHistory', JSON.stringify(messages));
      } catch (error) {
        console.error("Could not save chat history:", error);
      }
    }
  }, [messages]);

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
  
  const typeAndSpeak = (text: string, lang: string = 'hi-IN', options: { imageUrl?: string; videoUrl?: string; isLoadingVideo?: boolean } = {}, skipStartListening?: boolean) => {
    if (!isBrowser || !window.speechSynthesis) return;
  
    const messageId = generateUniqueId();
    setMessages(prev => [...prev, {
      id: messageId,
      type: 'assistant',
      content: '',
      language: lang,
      imageUrl: options.imageUrl,
      videoUrl: options.videoUrl,
      isLoadingVideo: options.isLoadingVideo
    }]);
  
    // Remove special characters for cleaner speech
    const cleanedText = text.replace(/[,.*\/#*"'`:;!?\/\(\)\-\+&_\$#@~`|•√π÷×§\\}{=\°¥€¢£%©®™✓]/g, ' ');
    const utterance = new SpeechSynthesisUtterance(cleanedText);
    utterance.lang = lang;
    utterance.rate = 1.0;
  
    let charIndex = 0;
    const typeInterval = setInterval(() => {
      setMessages(prev =>
        prev.map(msg =>
          msg.id === messageId ? { ...msg, content: text.substring(0, charIndex + 1) } : msg
        )
      );
      charIndex++;
      if (charIndex > text.length) {
        clearInterval(typeInterval);
      }
    }, 50);
  
    utterance.onend = () => {
      clearInterval(typeInterval);
      setMessages(prev =>
        prev.map(msg =>
          msg.id === messageId ? { ...msg, content: text } : msg
        )
      );
      if (!isProcessingRef.current && !showCamera && !showVideoRecorder) {
        startListening();
      }
    };
  
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return messageId;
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

  const getCameraDevices = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter(device => device.kind === 'videoinput');
      setVideoDevices(videoInputs);
    } catch (error) {
      console.error("Could not enumerate devices:", error);
    }
  };

  const getMediaStream = async (facingMode: 'user' | 'environment') => {
    cleanupMedia();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: facingMode } 
      });
      setCameraPermission(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      return stream;
    } catch (error) {
      console.error(`Error accessing camera with facingMode ${facingMode}:`, error);
      setCameraPermission(false);
      typeAndSpeak("मैं कैमरे तक नहीं पहुँच सकता। कृपया अनुमति सक्षम करें।", 'hi-IN');
      toast({
        variant: 'destructive',
        title: 'Camera Access Denied',
        description: 'Please enable camera permissions in your browser settings.',
      });
      return null;
    }
  };

  const handleOpenCamera = async () => {
    setShowCamera(true);
    stopListening();
    await getCameraDevices();
    await getMediaStream(currentCamera === 'user' ? 'user' : 'environment');
    typeAndSpeak("कैमरा खुल गया है।", 'hi-IN');
  };

  const handleCapturePhoto = () => {
    return new Promise<void>((resolve) => {
      const video = videoRef.current;
      if (video && video.readyState >= 3) {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUri = canvas.toDataURL('image/jpeg');
        
        addMessage('image', dataUri);
        typeAndSpeak("मैंने फोटो ले ली है।", 'hi-IN');
        
        setShowCamera(false);
        cleanupMedia();
        resolve();
      } else {
         setTimeout(() => resolve(handleCapturePhoto()), 100);
      }
    });
  };

  const handleTakePhotoCommand = async () => {
    setShowCamera(true);
    stopListening();
    await getCameraDevices();
    const stream = await getMediaStream(currentCamera === 'user' ? 'user' : 'environment');
    if(stream) {
      await handleCapturePhoto();
    }
  };

  const handleOpenVideoRecorder = async () => {
    setShowVideoRecorder(true);
    stopListening();
    await getCameraDevices();
    const stream = await getMediaStream(currentCamera === 'user' ? 'user' : 'environment');

    if (stream) {
        mediaRecorderRef.current = new MediaRecorder(stream);
        mediaRecorderRef.current.ondataavailable = (event) => {
            if (event.data.size > 0) {
            recordedChunksRef.current.push(event.data);
            }
        };
        mediaRecorderRef.current.onstop = () => {
            const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            
            addMessage('video', url);
            typeAndSpeak("वीडियो रिकॉर्ड हो गया है।", 'hi-IN');

            setShowVideoRecorder(false);
            cleanupMedia();
        };
        typeAndSpeak("वीडियो रिकॉर्डर तैयार है।", 'hi-IN');
    }
  };
  
  const handleStartRecordingCommand = async () => {
    await handleOpenVideoRecorder();
    setTimeout(() => {
        if(mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
            handleStartRecording();
        }
    }, 1000);
  }

  const handleStartRecording = () => {
    if (mediaRecorderRef.current) {
      recordedChunksRef.current = [];
      mediaRecorderRef.current.start();
      setIsRecording(true);
      typeAndSpeak("रिकॉर्डिंग शुरू।", 'hi-IN');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };
  
  const handleSwitchCamera = (facingMode: 'user' | 'environment') => {
    const newCamera = facingMode;
    setCurrentCamera(newCamera);
    typeAndSpeak(newCamera === 'user' ? "फ्रंट कैमरे पर स्विच कर रहा हूँ।" : "बैक कैमरे पर स्विच कर रहा हूँ।", 'hi-IN');
    if(showCamera) {
        getMediaStream(newCamera);
    }
    if (showVideoRecorder) {
        handleOpenVideoRecorder();
    }
  };

  const processCommand = async (command: string) => {
    if (!command || isProcessingRef.current) return;
    
    stopListening();
    setIsProcessing(true);
    setFeedback("सोच रहा हूँ...");
    setTranscript(command);

    if (attachedFile) {
      addMessage(attachedFile.type, attachedFile.dataUri);
    }
    addMessage('user', command);
    
    const fileToAnalyze = attachedFile;
    setAttachedFile(null);

    try {
      const interpreted = await interpretVoiceCommand({ voiceCommand: command });
      let messageIdToUpdate: string | undefined;

      if (fileToAnalyze) {
        const analyzeInput: AnalyzeMediaInput = {
          question: command,
          media: fileToAnalyze.dataUri
        };
        const result = await analyzeMedia(analyzeInput);
        typeAndSpeak(result.analysis, 'hi-IN');
      } else if (interpreted.intent === 'create_study_video') {
          messageIdToUpdate = typeAndSpeak("ठीक है, मैं आपके लिए एक वीडियो बना रहा हूँ। इसमें कुछ समय लग सकता है...", 'hi-IN', { isLoadingVideo: true });
          const result = await executePhoneAction({ voiceCommand: interpreted.action, intent: interpreted.intent });
          setMessages(prev => prev.map(msg => 
              msg.id === messageIdToUpdate 
              ? { ...msg, videoUrl: result.videoUrl, isLoadingVideo: false, content: "यह रहा आपका वीडियो:" } 
              : msg
          ));
          if (!result.videoUrl) {
            typeAndSpeak("क्षमा करें, वीडियो बनाने में कोई समस्या हुई।", 'hi-IN');
          }

      } else if (interpreted.intent === 'open_camera') {
        await handleOpenCamera();
        setIsProcessing(false);
        setTranscript('');
        return;
      }
       else if (interpreted.intent === 'take_photo') {
        await handleTakePhotoCommand();
      } else if (interpreted.intent === 'open_video_recorder') {
        await handleOpenVideoRecorder();
        setIsProcessing(false);
        setTranscript('');
        return;
      } else if (interpreted.intent === 'start_video_recording') {
        await handleStartRecordingCommand();
        setIsProcessing(false);
        setTranscript('');
        return;
      } else if (interpreted.intent === 'stop_video_recording') {
        handleStopRecording();
        typeAndSpeak("रिकॉर्डिंग रोक दी गई है।", 'hi-IN');
      } else if (interpreted.intent === 'switch_camera_front') {
        handleSwitchCamera('user');
      } else if (interpreted.intent === 'switch_camera_back') {
        handleSwitchCamera('environment');
      }
      else if (interpreted.intent === 'close_tab') {
          const result = await executePhoneAction({ voiceCommand: interpreted.action, intent: interpreted.intent });
          typeAndSpeak(result.executionResult, result.responseLanguage);
          setTimeout(() => window.close(), 2000);
      }
      else if (interpreted.intent === 'open_website' && interpreted.url) {
        window.open(interpreted.url, '_blank');
        const result = await executePhoneAction({ voiceCommand: interpreted.action, intent: interpreted.intent });
        typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl });
      } else if (interpreted.intent === 'open_youtube') {
        window.open('https://www.youtube.com', '_blank');
        const result = await executePhoneAction({ voiceCommand: interpreted.action, intent: interpreted.intent });
        typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl });
      } else if (interpreted.intent === 'open_whatsapp') {
        window.open('https://web.whatsapp.com/', '_blank');
        const result = await executePhoneAction({ voiceCommand: interpreted.action, intent: interpreted.intent });
        typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl });
      } else if (interpreted.intent === 'call' && interpreted.phoneNumber) {
        window.open(`tel:${interpreted.phoneNumber}`);
        const result = await executePhoneAction({ voiceCommand: interpreted.action, intent: interpreted.intent });
        typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl });
      } else {
        const result = await executePhoneAction({ voiceCommand: interpreted.action, intent: interpreted.intent });
        typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl, videoUrl: result.videoUrl });
      }

    } catch (error) {
      console.error("AI Action Error:", error);
      const errorMessage = "क्षमा करें, मुझे उस कमांड में समस्या हुई।";
      typeAndSpeak(errorMessage, 'hi-IN');
    } finally {
      setIsAwake(false);
      const interpreted = await interpretVoiceCommand({ voiceCommand: command });
      if (!['open_camera', 'open_video_recorder', 'start_video_recording', 'take_photo'].includes(interpreted.intent)) {
          setIsProcessing(false);
          setTranscript('');
      }
      startListening();
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUri = e.target?.result as string;
        const type = file.type.startsWith('image/') ? 'image' : 'video';
        setAttachedFile({ dataUri, type });
        addMessage(type, dataUri);
        typeAndSpeak(type === 'image' ? "फोटो संलग्न है। अब आप अपना प्रश्न पूछ सकते हैं।" : "वीडियो संलग्न है। अब आप अपना प्रश्न पूछ सकते हैं।", 'hi-IN');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const command = textInput.trim();
    if (command) {
      setTextInput('');
      await processCommand(command);
    }
  };

  const setupSpeechRecognition = () => {
    if (!SpeechRecognition || recognitionRef.current) return;

    const recognition = new SpeechRecognition() as CustomSpeechRecognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    
    recognition.onstart = () => {
      setIsListening(true);
       if (isAwake) {
        setFeedback("सुन रहा हूँ...");
      } else if (!isProcessingRef.current) {
        setFeedback("चिकू बोलो...");
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      // Continuous listening
      if (!isProcessingRef.current && !showCamera && !showVideoRecorder && !window.speechSynthesis.speaking) {
         startListening();
      }
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setMicPermission('denied');
        setFeedback("माइक्रोफ़ोन एक्सेस अस्वीकृत।");
        toast({
            title: "माइक्रोफ़ोन एक्सेस अस्वीकृत",
            description: "सहायक का उपयोग करने के लिए कृपया माइक्रोफ़ोन अनुमतियों को सक्षम करें।",
            variant: "destructive",
        });
      } else if (event.error !== 'no-speech' && event.error !== 'aborted' && event.error !== 'network') {
        console.error(`Speech Recognition Error: ${event.error}`);
      }
    };

    recognition.onresult = async (event) => {
      const finalTranscript = Array.from(event.results)
        .map(result => result[0])
        .map(result => result.transcript)
        .join('');
      
      const lastResult = event.results[event.results.length - 1];
      const lastTranscript = lastResult[0].transcript.trim().toLowerCase();

      if (isAwake) {
        if (lastResult.isFinal) {
          setTranscript('');
          setIsAwake(false);
          await processCommand(lastTranscript);
        } else {
          setTranscript(finalTranscript);
        }
      } else {
        if (lastTranscript.includes('chiku') || lastTranscript.includes('chikoo') || lastTranscript.includes('चीकू')) {
            setIsAwake(true);
            typeAndSpeak("जी बॉस?", 'hi-IN');
            setTranscript('');
        }
      }
    };
    
    recognitionRef.current = recognition;
  }

  const initAssistant = async (fromUserInteraction: boolean = false) => {
    if (isInitializedRef.current && !fromUserInteraction) return;
    isInitializedRef.current = true;
    
    if (!SpeechRecognition) {
      setFeedback("ब्राउज़र समर्थित नहीं है।");
      setMicPermission('not-supported');
      return;
    }
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      setMicPermission('granted');

      setupSpeechRecognition();
      if (messages.length === 0) {
        const welcomeText = "नमस्ते बॉस, मैं शेर सिंह। मैं आपकी सेवा के लिए तैयार हूँ।";
        setMessages([{ id: generateUniqueId(), type: 'assistant', content: welcomeText, language: 'hi-IN' }]);
        typeAndSpeak(welcomeText, 'hi-IN');
      } else {
         startListening();
      }

    } catch (error) {
      console.error("Microphone permission error:", error);
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        setMicPermission('denied');
        setFeedback("माइक्रोफ़ोन का उपयोग अस्वीकार कर दिया गया।");
      }
    }
  };

  useEffect(() => {
    const checkPermissionsAndInit = async () => {
      if (!isBrowser || isInitializedRef.current) return;
      if (!SpeechRecognition) {
          setMicPermission('not-supported');
          return;
      }
      if (!navigator.permissions) {
        // Fallback for browsers that don't support Permissions API
        // We will prompt on first user interaction
        setMicPermission('prompt');
        return;
      }
      try {
        const permissionStatus = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        setMicPermission(permissionStatus.state);

        if (permissionStatus.state === 'granted') {
          await initAssistant();
        }
        
        permissionStatus.onchange = () => {
          setMicPermission(permissionStatus.state);
        };
      } catch (error) {
        console.error("Could not query microphone permission:", error);
        setMicPermission('prompt'); // Assume we need to prompt
      }
    };

    checkPermissionsAndInit();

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
  
  useEffect(() => {
    if (!showCamera && !showVideoRecorder) {
        setIsProcessing(false);
        setTranscript('');
    }
  }, [showCamera, showVideoRecorder]);

  const getIndicatorIcon = () => {
    if (micPermission === 'denied') return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
    if (isProcessing) return <LoaderCircle className="w-20 h-20 md:w-24 md:h-24 text-accent animate-spin" />;
    if (isRecording) return <CircleDot className="w-20 h-20 md:w-24 md:h-24 text-red-500 animate-pulse" />;
    if (isListening || isAwake) return <Mic className="w-20 h-20 md:w-24 md:h-24 text-accent" />;
    return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
  };
  
  const handleClearMessages = () => {
    const welcomeText = "नमस्ते बॉस, मैं शेर सिंह। मैं आपकी सेवा के लिए तैयार हूँ।";
    setMessages([{ id: generateUniqueId(), type: 'assistant', content: welcomeText, language: 'hi-IN' }]);
    setAttachedFile(null);
    if(isBrowser) {
        localStorage.removeItem('chatHistory');
    }
  }

  const renderMainContent = () => {
    if (showCamera || showVideoRecorder) {
      return (
        <div className="w-full max-w-2xl flex flex-col items-center gap-4">
          <Card className="w-full bg-card/80 backdrop-blur-sm border-accent/30 shadow-lg animate-in fade-in-50">
            <CardContent className="p-2 relative">
              <video ref={videoRef} className="w-full aspect-video rounded-md" autoPlay muted playsInline />
                {videoDevices.length > 1 && (
                    <Button onClick={() => handleSwitchCamera(currentCamera === 'user' ? 'environment' : 'user')} size="icon" variant="outline" className="absolute bottom-4 right-4 bg-black/50 hover:bg-black/70 border-none text-white">
                    <RefreshCw className="h-5 w-5" />
                    </Button>
                )}
            </CardContent>
          </Card>
          {cameraPermission === false && (
            <Alert variant="destructive">
              <AlertTitle>Camera Access Denied</AlertTitle>
              <AlertDescription>
                Please enable camera permissions in your browser settings.
              </AlertDescription>
            </Alert>
          )}
        </div>
      );
    }
    return null;
  }
  
  const renderBottomControls = () => {
    if (showCamera) {
      return (
        <div className="flex justify-center w-full">
          <Button onClick={() => handleCapturePhoto()} size="lg" disabled={cameraPermission === false}>
            <Camera className="mr-2 h-5 w-5" />
            फोटो खींचें
          </Button>
        </div>
      );
    }

    if (showVideoRecorder) {
       return (
        <div className="flex justify-center w-full">
          <Button onClick={isRecording ? handleStopRecording : handleStartRecording} size="lg" variant={isRecording ? 'destructive' : 'default'} disabled={cameraPermission === false}>
            {isRecording ? <Square className="mr-2 h-5 w-5" /> : <Video className="mr-2 h-5 w-5" />}
            {isRecording ? 'रिकॉर्डिंग रोकें' : 'रिकॉर्डिंग शुरू करें'}
          </Button>
        </div>
      );
    }

    return (
       <form onSubmit={handleSendMessage} className="w-full flex items-center gap-2">
        <Button type="button" size="icon" variant="outline" className="bg-card/80" onClick={() => fileInputRef.current?.click()}>
            <Paperclip className="h-5 w-5" />
            <span className="sr-only">Attach file</span>
        </Button>
        <Input 
            ref={fileInputRef}
            type="file" 
            className="hidden" 
            onChange={handleFileChange} 
            accept="image/*,video/*"
        />
        <Input 
            type="text" 
            placeholder={isListening ? (isAwake ? "मैं सुन रहा हूँ..." : "चिकू बोलो...") : "बोलने के लिए माइक पर क्लिक करें..."}
            value={textInput || transcript} 
            onChange={(e) => setTextInput(e.target.value)} 
            className="flex-1 bg-card/80"
            disabled={isProcessing}
        />
        <Button type="submit" size="icon" disabled={isProcessing || (!textInput && !attachedFile && !transcript)}>
            <Send className="h-5 w-5" />
            <span className="sr-only">Send</span>
        </Button>
       </form>
    );
  }

  if (micPermission !== 'granted' && micPermission !== 'prompt') {
    return (
       <div className="flex flex-col items-center justify-center w-full min-h-screen bg-background text-foreground p-4 overflow-hidden">
        <div className="text-center max-w-lg">
            <h1 className="text-4xl md:text-5xl font-bold text-accent font-headline">Sher Singh</h1>
            <p className="text-lg text-foreground/80 mt-4 mb-8">सहायक का उपयोग करने के लिए माइक्रोफ़ोन सक्षम करें।</p>
            
            {micPermission === 'denied' && (
              <Alert variant="destructive" className="mb-8">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Microphone Access Denied</AlertTitle>
                <AlertDescription>
                  You have denied microphone access. To use the assistant, please enable it in your browser's site settings for this page.
                </AlertDescription>
              </Alert>
            )}

            {micPermission === 'not-supported' && (
              <Alert variant="destructive" className="mb-8">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Browser Not Supported</AlertTitle>
                <AlertDescription>
                  Your browser does not support the Web Speech API required for this assistant.
                </AlertDescription>
              </Alert>
            )}
        </div>
       </div>
    )
  }
  
  if (micPermission === 'prompt' && !isInitializedRef.current) {
    return (
        <div className="flex flex-col items-center justify-center w-full min-h-screen bg-background text-foreground p-4 overflow-hidden">
        <div className="text-center max-w-lg">
            <h1 className="text-4xl md:text-5xl font-bold text-accent font-headline">Sher Singh</h1>
            <p className="text-lg text-foreground/80 mt-4 mb-8">सहायक का उपयोग करने के लिए माइक्रोफ़ोन सक्षम करें।</p>
            <Button onClick={() => initAssistant(true)} size="lg">
                <Mic className="mr-2 h-5 w-5" />
                माइक्रोफ़ोन सक्षम करें
            </Button>
        </div>
       </div>
    )
  }

  const showWelcomeEmoji = messages.length <= 1;

  return (
    <div className="flex flex-col items-center w-full min-h-screen bg-background text-foreground p-4 overflow-hidden">
      <div className="absolute top-8 text-center px-4">
        <h1 className="text-4xl md:text-5xl font-bold text-accent font-headline">Sher Singh</h1>
         <p className="text-lg text-foreground/80 mt-2">{isProcessing ? 'सोच रहा हूँ...' : (isAwake ? 'सुन रहा हूँ...' : (isListening ? 'चिकू बोलो...' : (isRecording ? 'रिकॉर्डिंग...' : 'शुरू करने के लिए बोलें')))}</p>
      </div>
      
      {messages.length > 1 && (
        <Button 
          variant="outline" 
          size="icon" 
          className="absolute top-8 right-4 z-10 bg-card/80"
          onClick={handleClearMessages}
        >
          <Trash2 className="h-4 w-4" />
          <span className="sr-only">Clear Chat</span>
        </Button>
      )}

      <div className="w-full flex-1 max-w-2xl flex flex-col justify-end pb-40 pt-28">
        {showWelcomeEmoji && (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-9xl animate-in fade-in-50 duration-500">
              😊
            </div>
          </div>
        )}
        {!showWelcomeEmoji && (
          <ScrollArea className="flex-1 w-full">
              <div className="space-y-6 pr-4">
                  {messages.map((message) => (
                      <div key={message.id} className={cn("flex items-end gap-3", message.type === 'user' && "justify-end")}>
                          {message.type !== 'user' && (
                              <Avatar className="h-10 w-10">
                                <AvatarImage src="/sher-singh-avatar.png" alt="Sher Singh" />
                                <AvatarFallback>SS</AvatarFallback>
                              </Avatar>
                          )}
                          <div className={cn("rounded-lg p-3 max-w-sm md:max-w-md", 
                              message.type === 'user' ? "bg-primary text-primary-foreground" : "bg-card/80 backdrop-blur-sm border border-accent/30"
                          )}>
                              {message.type === 'image' && <Image src={message.content} alt="Captured image" width={300} height={225} className="rounded-md" />}
                              {message.type === 'video' && message.content && <video src={message.content} controls className="w-full rounded-md" />}
                              {message.type !== 'image' && message.type !== 'video' && <p className="text-base">{message.content}</p>}
                               {message.imageUrl && <Image src={message.imageUrl} alt="Assistant generated image" width={300} height={225} className="rounded-md mt-2" />}
                               {message.videoUrl && <video src={message.videoUrl} controls className="w-full rounded-md mt-2" />}
                               {message.isLoadingVideo && (
                                <div className="flex items-center gap-2 mt-2">
                                  <LoaderCircle className="w-5 h-5 animate-spin" />
                                  <p>Generating video...</p>
                                </div>
                               )}
                          </div>
                           {message.type === 'user' && (
                              <Avatar className="h-10 w-10">
                                <AvatarFallback>You</AvatarFallback>
                              </Avatar>
                          )}
                      </div>
                  ))}
                  {renderMainContent()}
                  <div ref={messagesEndRef} />
              </div>
          </ScrollArea>
        )}
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-4 bg-background/80 backdrop-blur-sm">
        <div className="flex flex-col items-center">
          {(!showCamera && !showVideoRecorder) && (
            <div
              className={cn(
                "relative flex items-center justify-center w-36 h-36 rounded-full transition-all duration-300 ease-in-out mb-4 bg-card/50 border-4 border-accent/30",
                isListening || isRecording ? "bg-accent/20" : "bg-primary/10",
              )}
            >
              <div className={cn("absolute inset-0 rounded-full", (isListening || isRecording || isAwake) && "animate-pulse-glow")}></div>
              <div className="absolute inset-2 rounded-full border-2 border-accent/50"></div>
              {getIndicatorIcon()}
            </div>
          )}
          
          <div className="w-full max-w-2xl flex flex-col items-center text-center px-4 gap-4">
             {renderBottomControls()}
          </div>
        </div>
      </div>
    </div>
  );
}

    
    

    