"use client";

import { useState, useRef } from "react";
import axios from "axios";
import { FiMic, FiSend, FiStopCircle } from "react-icons/fi";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000";

interface Message {
  role: "user" | "assistant";
  content: string;
  audioUrl?: string;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const audioChunks = useRef<Blob[]>([]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder.current = new MediaRecorder(stream);
      audioChunks.current = [];

      mediaRecorder.current.ondataavailable = (e) => {
        audioChunks.current.push(e.data);
      };

      mediaRecorder.current.onstop = async () => {
        const audioBlob = new Blob(audioChunks.current, { type: "audio/webm" });
        await sendAudio(audioBlob);
      };

      mediaRecorder.current.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Microphone access denied", err);
    }
  };

  const stopRecording = () => {
    mediaRecorder.current?.stop();
    mediaRecorder.current?.stream.getTracks().forEach(track => track.stop());
    setIsRecording(false);
  };

  const sendAudio = async (blob: Blob) => {
    const formData = new FormData();
    formData.append("audio", blob, "recording.webm");

    try {
      const res = await axios.post(`${BACKEND_URL}/api/transcribe`, formData);
      const text = res.data.text;
      setInput(text);
      // Optionally auto-send
      // sendMessage(text);
    } catch (err) {
      console.error("Transcription failed", err);
    }
  };

  const sendMessage = async (content: string) => {
    if (!content.trim()) return;

    const userMsg: Message = { role: "user", content };
    setMessages(prev => [...prev, userMsg]);
    setInput("");

    const formData = new FormData();
    formData.append("message", content);
    if (sessionId) formData.append("session_id", sessionId);

    try {
      const res = await axios.post(`${BACKEND_URL}/api/chat`, formData);
      const { response, session_id } = res.data;
      if (!sessionId) setSessionId(session_id);

      const assistantMsg: Message = { role: "assistant", content: response };
      setMessages(prev => [...prev, assistantMsg]);

      // Fetch TTS audio
      const ttsForm = new FormData();
      ttsForm.append("text", response);
      const ttsRes = await axios.post(`${BACKEND_URL}/api/tts`, ttsForm, {
        responseType: "blob",
      });
      const audioUrl = URL.createObjectURL(ttsRes.data);
      assistantMsg.audioUrl = audioUrl;
      setMessages(prev => [...prev]); // re-render to show audio
    } catch (err) {
      console.error("Chat error", err);
    }
  };

  return (
    <main className="flex flex-col h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="p-4 border-b border-gray-700">
        <h1 className="text-xl font-semibold">Voice Learning Assistant</h1>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-xl p-3 rounded-lg ${msg.role === "user" ? "bg-blue-600" : "bg-gray-700"}`}>
              <p>{msg.content}</p>
              {msg.audioUrl && (
                <audio controls src={msg.audioUrl} className="mt-2 w-full" autoPlay />
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Input area */}
      <div className="p-4 border-t border-gray-700">
        <div className="flex items-center gap-2">
          <button
            onClick={isRecording ? stopRecording : startRecording}
            className={`p-3 rounded-full ${isRecording ? "bg-red-600 animate-pulse" : "bg-gray-600"}`}
          >
            {isRecording ? <FiStopCircle size={20} /> : <FiMic size={20} />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendMessage(input)}
            placeholder="Type your message..."
            className="flex-1 p-3 bg-gray-800 rounded-lg border border-gray-700 focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={() => sendMessage(input)}
            className="p-3 bg-blue-600 rounded-full hover:bg-blue-700"
          >
            <FiSend size={20} />
          </button>
        </div>
      </div>
    </main>
  );
}