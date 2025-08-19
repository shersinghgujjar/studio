
      'use client';

import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, LoaderCircle, Camera, Video, Square, CircleDot, Send, Trash2, AlertTriangle, Paperclip, RefreshCw, Languages, Settings } from 'lucide-react';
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';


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
  const [isTranslateOpen, setIsTranslateOpen] = useState(false);
  const [translateText, setTranslateText] = useState('');
  const [translateLanguage, setTranslateLanguage] = useState('');
  const [chatLanguage, setChatLanguage] = useState('hi-IN');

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

  // Load settings and chat history from localStorage on initial render
  useEffect(() => {
    if (isBrowser) {
      try {
        const savedLang = localStorage.getItem('chatLanguage');
        if (savedLang) {
          setChatLanguage(savedLang);
        }

        const savedMessages = localStorage.getItem('chatHistory');
        if (savedMessages && JSON.parse(savedMessages).length > 0) {
          setMessages(JSON.parse(savedMessages));
        } else {
            const welcomeText = chatLanguage.startsWith('hi') ? "नमस्ते बॉस, मैं शेर सिंह। मैं आपकी सेवा के लिए तैयार हूँ।" : "Hello Boss, I am Sher Singh. I am ready to serve you.";
            // Set initial message but don't speak it automatically on first load, wait for user interaction.
            setMessages([{ id: generateUniqueId(), type: 'assistant', content: welcomeText, language: chatLanguage }]);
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
        if (messages.length === 1 && messages[0].content.includes("नमस्ते बॉस") || messages[0].content.includes("Hello Boss")) {
            return;
        }
        // Create a lighter version of messages to save, excluding large data URIs from content of media messages.
        const messagesToSave = messages.map(msg => {
          if (msg.type === 'image' && msg.content.startsWith('data:image')) {
            return { ...msg, content: '[Image]' };
          }
          if (msg.type === 'video' && msg.content.startsWith('data:video') || msg.content.startsWith('blob:')) {
            return { ...msg, content: '[Video]' };
          }
          if (msg.imageUrl) {
            // Don't save generated imageUrl
            const { imageUrl, ...rest } = msg;
            return rest;
          }
           if (msg.videoUrl) {
            // Don't save generated videoUrl
            const { videoUrl, ...rest } = msg;
            return rest;
          }
          return msg;
        });

        localStorage.setItem('chatHistory', JSON.stringify(messagesToSave));
      } catch (error) {
        console.error("Could not save chat history:", error);
        if (error instanceof DOMException && error.name === 'QuotaExceededError') {
             toast({
                variant: 'destructive',
                title: 'Storage Full',
                description: 'Chat history is too large to save. Older messages will not be saved.',
            });
        }
      }
    }
  }, [messages, toast]);

  useEffect(() => {
      if(isBrowser) {
        localStorage.setItem('chatLanguage', chatLanguage);
        if (recognitionRef.current) {
            recognitionRef.current.lang = chatLanguage;
        }
      }
  }, [chatLanguage]);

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
  
  const typeAndSpeak = (text: string, lang: string = chatLanguage, options: { imageUrl?: string; videoUrl?: string; isLoadingVideo?: boolean } = {}) => {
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
  
    stopListening();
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
      typeAndSpeak(chatLanguage.startsWith('hi') ? "मैं कैमरे तक नहीं पहुँच सकता। कृपया अनुमति सक्षम करें।" : "I can't access the camera. Please enable permissions.", chatLanguage);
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
    typeAndSpeak(chatLanguage.startsWith('hi') ? "कैमरा खुल गया है।" : "Camera is open.", chatLanguage);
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
        typeAndSpeak(chatLanguage.startsWith('hi') ? "मैंने फोटो ले ली है।" : "I've taken the photo.", chatLanguage);
        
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
            typeAndSpeak(chatLanguage.startsWith('hi') ? "वीडियो रिकॉर्ड हो गया है।" : "Video has been recorded.", chatLanguage);

            setShowVideoRecorder(false);
            cleanupMedia();
        };
        typeAndSpeak(chatLanguage.startsWith('hi') ? "वीडियो रिकॉर्डर तैयार है।" : "Video recorder is ready.", chatLanguage);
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
      typeAndSpeak(chatLanguage.startsWith('hi') ? "रिकॉर्डिंग शुरू।" : "Recording started.", chatLanguage);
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
    typeAndSpeak(newCamera === 'user' ? (chatLanguage.startsWith('hi') ? "फ्रंट कैमरे पर स्विच कर रहा हूँ।" : "Switching to front camera.") : (chatLanguage.startsWith('hi') ? "बैक कैमरे पर स्विच कर रहा हूँ।" : "Switching to back camera."), chatLanguage);
    if(showCamera) {
        getMediaStream(newCamera);
    }
    if (showVideoRecorder) {
        handleOpenVideoRecorder();
    }
  };

  const processCommand = async (command: string, options: { textToTranslate?: string; targetLanguage?: string; } = {}) => {
    if (!command && !options.textToTranslate || isProcessingRef.current) return;
    
    stopListening();
    setIsProcessing(true);
    setTranscript(command);

    if (attachedFile) {
      addMessage(attachedFile.type, attachedFile.dataUri);
    }
    // Don't add a user message if it's just a translation request from the dialog
    if (command) {
        addMessage('user', command);
    }
    
    const fileToAnalyze = attachedFile;
    setAttachedFile(null);

    try {
      const interpreted = await interpretVoiceCommand({ voiceCommand: command });
      let messageIdToUpdate: string | undefined;

      const baseActionPayload = {
        voiceCommand: interpreted.action,
        intent: interpreted.intent,
        chatLanguage: chatLanguage
      };

      if (fileToAnalyze) {
        const analyzeInput: AnalyzeMediaInput = {
          question: command,
          media: fileToAnalyze.dataUri
        };
        const result = await analyzeMedia(analyzeInput);
        typeAndSpeak(result.analysis, 'hi-IN');
      } else if (interpreted.intent === 'translate_text' && interpreted.textToTranslate && interpreted.targetLanguage) {
        const result = await executePhoneAction({
          ...baseActionPayload,
          textToTranslate: interpreted.textToTranslate,
          targetLanguage: interpreted.targetLanguage,
        });
        typeAndSpeak(result.executionResult, result.responseLanguage);
      } else if (options.textToTranslate && options.targetLanguage) {
         addMessage('user', `Translate "${options.textToTranslate}" to ${options.targetLanguage}`);
         const result = await executePhoneAction({
          voiceCommand: `Translate "${options.textToTranslate}" to ${options.targetLanguage}`,
          intent: 'translate_text',
          textToTranslate: options.textToTranslate,
          targetLanguage: options.targetLanguage,
          chatLanguage: chatLanguage,
        });
        typeAndSpeak(result.executionResult, result.responseLanguage);
      } else if (interpreted.intent === 'create_study_video') {
          const loadingMessage = chatLanguage.startsWith('hi') ? "ठीक है, मैं आपके लिए एक वीडियो बना रहा हूँ। इसमें कुछ समय लग सकता है..." : "Okay, I'm creating a video for you. This might take a moment...";
          messageIdToUpdate = typeAndSpeak(loadingMessage, chatLanguage, { isLoadingVideo: true });
          const result = await executePhoneAction(baseActionPayload);
          setMessages(prev => prev.map(msg => 
              msg.id === messageIdToUpdate 
              ? { ...msg, videoUrl: result.videoUrl, isLoadingVideo: false, content: chatLanguage.startsWith('hi') ? "यह रहा आपका वीडियो:" : "Here is your video:" } 
              : msg
          ));
          if (!result.videoUrl) {
            typeAndSpeak(chatLanguage.startsWith('hi') ? "क्षमा करें, वीडियो बनाने में कोई समस्या हुई।" : "Sorry, there was an issue creating the video.", chatLanguage);
          }

      } else if (interpreted.intent === 'open_camera') {
        await handleOpenCamera();
      }
       else if (interpreted.intent === 'take_photo') {
        await handleTakePhotoCommand();
      } else if (interpreted.intent === 'open_video_recorder') {
        await handleOpenVideoRecorder();
      } else if (interpreted.intent === 'start_video_recording') {
        await handleStartRecordingCommand();
      } else if (interpreted.intent === 'stop_video_recording') {
        handleStopRecording();
        typeAndSpeak(chatLanguage.startsWith('hi') ? "रिकॉर्डिंग रोक दी गई है।" : "Recording stopped.", chatLanguage);
      } else if (interpreted.intent === 'switch_camera_front') {
        handleSwitchCamera('user');
      } else if (interpreted.intent === 'switch_camera_back') {
        handleSwitchCamera('environment');
      }
      else if (interpreted.intent === 'close_tab') {
          const result = await executePhoneAction(baseActionPayload);
          typeAndSpeak(result.executionResult, result.responseLanguage);
          setTimeout(() => window.close(), 2000);
      }
      else if (interpreted.intent === 'open_website' && interpreted.url) {
        window.open(interpreted.url, '_blank');
        const result = await executePhoneAction(baseActionPayload);
        typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl });
      } else if (interpreted.intent === 'open_youtube') {
        window.open('https://www.youtube.com', '_blank');
        const result = await executePhoneAction(baseActionPayload);
        typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl });
      } else if (interpreted.intent === 'open_whatsapp') {
        window.open('https://web.whatsapp.com/', '_blank');
        const result = await executePhoneAction(baseActionPayload);
        typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl });
      } else if (interpreted.intent === 'open_app' && interpreted.appName === 'Chrome') {
          window.open('https://www.google.com', '_blank');
          const result = await executePhoneAction(baseActionPayload);
          typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl });
      } else if (interpreted.intent === 'call' && interpreted.phoneNumber) {
        window.open(`tel:${interpreted.phoneNumber}`);
        const result = await executePhoneAction(baseActionPayload);
        typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl });
      } else {
        const result = await executePhoneAction(baseActionPayload);
        typeAndSpeak(result.executionResult, result.responseLanguage, { imageUrl: result.imageUrl, videoUrl: result.videoUrl });
      }

    } catch (error) {
      console.error("AI Action Error:", error);
      const errorMessage = chatLanguage.startsWith('hi') ? "क्षमा करें, मुझे उस कमांड में समस्या हुई।" : "Sorry, I had trouble with that command.";
      typeAndSpeak(errorMessage, chatLanguage);
    } finally {
      setIsProcessing(false);
      setTranscript('');
      // Don't auto-start listening, wait for utterance onEnd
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
        typeAndSpeak(type === 'image' ? (chatLanguage.startsWith('hi') ? "फोटो संलग्न है। अब आप अपना प्रश्न पूछ सकते हैं।" : "Photo attached. You can now ask your question.") : (chatLanguage.startsWith('hi') ? "वीडियो संलग्न है। अब आप अपना प्रश्न पूछ सकते हैं।" : "Video attached. You can now ask your question."), chatLanguage);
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

  const handleTranslate = async () => {
    if (translateText && translateLanguage) {
      setIsTranslateOpen(false);
      await processCommand('', { textToTranslate: translateText, targetLanguage: translateLanguage });
      setTranslateText('');
      setTranslateLanguage('');
    }
  };

  const setupSpeechRecognition = () => {
    if (!SpeechRecognition || recognitionRef.current) return;

    const recognition = new SpeechRecognition() as CustomSpeechRecognition;
    recognition.continuous = false; // Process after each utterance
    recognition.interimResults = true;
    recognition.lang = chatLanguage;
    
    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onend = () => {
      setIsListening(false);
      if (!isProcessingRef.current && !window.speechSynthesis.speaking && !showCamera && !showVideoRecorder) {
        startListening();
      }
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setMicPermission('denied');
        toast({
            title: chatLanguage.startsWith('hi') ? "माइक्रोफ़ोन एक्सेस अस्वीकृत" : "Microphone Access Denied",
            description: chatLanguage.startsWith('hi') ? "सहायक का उपयोग करने के लिए कृपया माइक्रोफ़ोन अनुमतियों को सक्षम करें।" : "Please enable microphone permissions to use the assistant.",
            variant: "destructive",
        });
      } else if (event.error !== 'no-speech' && event.error !== 'aborted' && event.error !== 'network') {
        console.error(`Speech Recognition Error: ${event.error}`);
      }
    };

    recognition.onresult = async (event) => {
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          setTranscript(event.results[i][0].transcript);
        }
      }

      finalTranscript = finalTranscript.trim();
      if (finalTranscript) {
        setTranscript('');
        processCommand(finalTranscript);
      }
    };
    
    recognitionRef.current = recognition;
  }

  const initAssistant = async (fromUserInteraction: boolean = false) => {
    if (isInitializedRef.current && !fromUserInteraction) return;
    isInitializedRef.current = true;
    
    if (!SpeechRecognition) {
      setMicPermission('not-supported');
      return;
    }
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      setMicPermission('granted');

      setupSpeechRecognition();
      if (messages.length <= 1) { // Only speak welcome if no real history
        const welcomeText = chatLanguage.startsWith('hi') ? "नमस्ते बॉस, मैं शेर सिंह। मैं आपकी सेवा के लिए तैयार हूँ।" : "Hello Boss, I am Sher Singh. I am ready to serve you.";
        typeAndSpeak(welcomeText, chatLanguage);
      } else {
         startListening();
      }

    } catch (error) {
      console.error("Microphone permission error:", error);
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        setMicPermission('denied');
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
        setMicPermission('prompt'); 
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
    if (!showCamera && !showVideoRecorder && micPermission === 'granted') {
      setIsProcessing(false);
      setTranscript('');
      startListening();
    }
  }, [showCamera, showVideoRecorder, micPermission]);

  const getIndicatorIcon = () => {
    if (micPermission === 'denied') return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
    if (isProcessing) return <LoaderCircle className="w-20 h-20 md:w-24 md:h-24 text-accent animate-spin" />;
    if (isRecording) return <CircleDot className="w-20 h-20 md:w-24 md:h-24 text-red-500 animate-pulse" />;
    if (isListening) return <Mic className="w-20 h-20 md:w-24 md:h-24 text-accent" />;
    return <MicOff className="w-20 h-20 md:w-24 md:h-24 text-accent/70" />;
  };
  
  const handleClearMessages = () => {
    const welcomeText = chatLanguage.startsWith('hi') ? "नमस्ते बॉस, मैं शेर सिंह। मैं आपकी सेवा के लिए तैयार हूँ।" : "Hello Boss, I am Sher Singh. I am ready to serve you.";
    setMessages([{ id: generateUniqueId(), type: 'assistant', content: welcomeText, language: chatLanguage }]);
    setAttachedFile(null);
    if(isBrowser) {
        localStorage.removeItem('chatHistory');
    }
  }
  
  const handleMicButtonClick = () => {
    if (micPermission === 'granted') {
      if (isListening) {
        stopListening();
      } else {
        startListening();
      }
    } else {
      initAssistant(true);
    }
  };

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
          <Button onClick={handleCapturePhoto} size="lg" disabled={cameraPermission === false}>
            <Camera className="mr-2 h-5 w-5" />
            {chatLanguage.startsWith('hi') ? 'फोटो खींचें' : 'Take Photo'}
          </Button>
        </div>
      );
    }

    if (showVideoRecorder) {
       return (
        <div className="flex justify-center w-full">
          <Button onClick={isRecording ? handleStopRecording : handleStartRecording} size="lg" variant={isRecording ? 'destructive' : 'default'} disabled={cameraPermission === false}>
            {isRecording ? <Square className="mr-2 h-5 w-5" /> : <Video className="mr-2 h-5 w-5" />}
            {isRecording ? (chatLanguage.startsWith('hi') ? 'रिकॉर्डिंग रोकें' : 'Stop Recording') : (chatLanguage.startsWith('hi') ? 'रिकॉर्डिंग शुरू करें' : 'Start Recording')}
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
        <Popover>
            <PopoverTrigger asChild>
                <Button type="button" size="icon" variant="outline" className="bg-card/80">
                    <Settings className="h-5 w-5" />
                    <span className="sr-only">Settings</span>
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
                <div className="p-4 grid gap-4">
                    <div className="space-y-2">
                        <h4 className="font-medium leading-none">Settings</h4>
                        <p className="text-sm text-muted-foreground">
                            Adjust assistant settings.
                        </p>
                    </div>
                     <div className="grid gap-2">
                        <Label htmlFor="chat-language">Chat Language</Label>
                        <Select onValueChange={setChatLanguage} defaultValue={chatLanguage}>
                            <SelectTrigger id="chat-language">
                                <SelectValue placeholder="Select a language" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="en-US">English (US)</SelectItem>
                                <SelectItem value="en-GB">English (UK)</SelectItem>
                                <SelectItem value="hi-IN">Hindi</SelectItem>
                                <SelectItem value="es-ES">Spanish</SelectItem>
                                <SelectItem value="fr-FR">French</SelectItem>
                                <SelectItem value="de-DE">German</SelectItem>
                                <SelectItem value="ja-JP">Japanese</SelectItem>
                                <SelectItem value="pt-BR">Portuguese (BR)</SelectItem>
                                <SelectItem value="ru-RU">Russian</SelectItem>
                                <SelectItem value="zh-CN">Chinese (Simplified)</SelectItem>
                                <SelectItem value="ar-SA">Arabic</SelectItem>
                                <SelectItem value="it-IT">Italian</SelectItem>
                                <SelectItem value="ko-KR">Korean</SelectItem>
                                <SelectItem value="nl-NL">Dutch</SelectItem>
                                <SelectItem value="tr-TR">Turkish</SelectItem>
                                <SelectItem value="pl-PL">Polish</SelectItem>
                                <SelectItem value="sv-SE">Swedish</SelectItem>
                                <SelectItem value="id-ID">Indonesian</SelectItem>
                                <SelectItem value="vi-VN">Vietnamese</SelectItem>
                                <SelectItem value="th-TH">Thai</SelectItem>
                                <SelectItem value="el-GR">Greek</SelectItem>
                                <SelectItem value="he-IL">Hebrew</SelectItem>
                                <SelectItem value="da-DK">Danish</SelectItem>
                                <SelectItem value="fi-FI">Finnish</SelectItem>
                                <SelectItem value="no-NO">Norwegian</SelectItem>
                                <SelectItem value="hu-HU">Hungarian</SelectItem>
                                <SelectItem value="cs-CZ">Czech</SelectItem>
                                <SelectItem value="ro-RO">Romanian</SelectItem>
                                <SelectItem value="sk-SK">Slovak</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                     <Button type="button" size="sm" variant="outline" onClick={() => setIsTranslateOpen(true)}>
                        <Languages className="mr-2 h-4 w-4" />
                        Open Translator
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
        <Input 
            type="text" 
            placeholder={isListening ? (chatLanguage.startsWith('hi') ? "सुन रहा हूँ..." : "Listening...") : (chatLanguage.startsWith('hi') ? "बोलने के लिए माइक पर क्लिक करें..." : "Click mic to speak...")}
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

  return (
    <>
    <Dialog open={isTranslateOpen} onOpenChange={setIsTranslateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Translate Text</DialogTitle>
            <DialogDescription>
              Enter the text you want to translate and select the target language.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="text-to-translate" className="text-right">
                Text
              </Label>
              <Textarea
                id="text-to-translate"
                value={translateText}
                onChange={(e) => setTranslateText(e.target.value)}
                className="col-span-3"
                placeholder="Enter text..."
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="target-language" className="text-right">
                Language
              </Label>
              <Select onValueChange={setTranslateLanguage} defaultValue={translateLanguage}>
                  <SelectTrigger className="col-span-3">
                    <SelectValue placeholder="Select a language" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="English">English</SelectItem>
                    <SelectItem value="Hindi">Hindi</SelectItem>
                    <SelectItem value="Spanish">Spanish</SelectItem>
                    <SelectItem value="French">French</SelectItem>
                    <SelectItem value="German">German</SelectItem>
                    <SelectItem value="Japanese">Japanese</SelectItem>
                    <SelectItem value="Portuguese">Portuguese</SelectItem>
                    <SelectItem value="Russian">Russian</SelectItem>
                    <SelectItem value="Chinese (Simplified)">Chinese (Simplified)</SelectItem>
                    <SelectItem value="Arabic">Arabic</SelectItem>
                    <SelectItem value="Italian">Italian</SelectItem>
                    <SelectItem value="Korean">Korean</SelectItem>
                    <SelectItem value="Dutch">Dutch</SelectItem>
                    <SelectItem value="Turkish">Turkish</SelectItem>
                    <SelectItem value="Polish">Polish</SelectItem>
                    <SelectItem value="Swedish">Swedish</SelectItem>
                    <SelectItem value="Indonesian">Indonesian</SelectItem>
                    <SelectItem value="Vietnamese">Vietnamese</SelectItem>
                    <SelectItem value="Thai">Thai</SelectItem>
                    <SelectItem value="Greek">Greek</SelectItem>
                    <SelectItem value="Hebrew">Hebrew</SelectItem>
                    <SelectItem value="Danish">Danish</SelectItem>
                    <SelectItem value="Finnish">Finnish</SelectItem>
                    <SelectItem value="Norwegian">Norwegian</SelectItem>
                    <SelectItem value="Hungarian">Hungarian</SelectItem>
                    <SelectItem value="Czech">Czech</SelectItem>
                    <SelectItem value="Romanian">Romanian</SelectItem>
                    <SelectItem value="Slovak">Slovak</SelectItem>
                  </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
                <Button type="button" variant="secondary">Cancel</Button>
            </DialogClose>
            <Button type="button" onClick={handleTranslate} disabled={!translateText || !translateLanguage}>Translate</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    <div className="flex flex-col items-center w-full min-h-screen bg-background text-foreground p-4">
      <div className="fixed top-0 left-0 right-0 z-10 p-4 bg-background/80 backdrop-blur-sm">
        <div className="text-center max-w-2xl mx-auto">
            <h1 className="text-4xl md:text-5xl font-bold text-accent font-headline">Sher Singh</h1>
            <p className="text-lg text-foreground/80 mt-2">{isProcessing ? (chatLanguage.startsWith('hi') ? 'सोच रहा हूँ...' : 'Thinking...') : (isListening ? (chatLanguage.startsWith('hi') ? 'सुन रहा हूँ...' : 'Listening...') : (isRecording ? (chatLanguage.startsWith('hi') ? 'रिकॉर्डिंग...' : 'Recording...') : (chatLanguage.startsWith('hi') ? 'शुरू करने के लिए बोलें' : 'Speak to start')))}</p>
        </div>
        {messages.length > 1 && (
            <Button 
            variant="outline" 
            size="icon" 
            className="absolute top-1/2 -translate-y-1/2 right-4 z-20 bg-card/80"
            onClick={handleClearMessages}
            >
            <Trash2 className="h-4 w-4" />
            <span className="sr-only">Clear Chat</span>
            </Button>
        )}
      </div>

      <div className="w-full max-w-2xl flex-1 flex flex-col pt-32 pb-4">
        <ScrollArea className="flex-1 w-full pr-4 -mr-4">
            <div className="space-y-6">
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
                            {message.type === 'image' && message.content.startsWith('data:image') && <Image src={message.content} alt="Captured image" width={300} height={225} className="rounded-md" />}
                            {message.type === 'video' && message.content && (message.content.startsWith('data:video') || message.content.startsWith('blob:')) && <video src={message.content} controls className="w-full rounded-md" />}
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

        <div className="w-full flex-shrink-0 pt-4">
            <div className="flex flex-col items-center gap-4">
                {(!showCamera && !showVideoRecorder) && (
                    <button
                        onClick={handleMicButtonClick}
                        className={cn(
                        "relative flex items-center justify-center w-28 h-28 rounded-full transition-all duration-300 ease-in-out bg-card/50 border-4 border-accent/30",
                        isListening || isRecording ? "bg-accent/20" : "bg-primary/10",
                        )}
                    >
                        <div className={cn("absolute inset-0 rounded-full", (isListening || isRecording) && "animate-pulse-glow")}></div>
                        <div className="absolute inset-1 rounded-full border-2 border-accent/50"></div>
                        <div className='w-20 h-20 md:w-24 md:h-24'>
                        {getIndicatorIcon()}
                        </div>
                    </button>
                )}
                {renderBottomControls()}
            </div>
        </div>
      </div>
    </div>
    </>
  );
}
