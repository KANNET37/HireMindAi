import React, { useState, useCallback, useEffect } from 'react';
import type { Chat } from '@google/genai';
import { InterviewPhase, type InterviewData, type ChatMessage, type FeedbackReportData } from './types';
import SetupForm from './components/SetupForm';
import InterviewScreen from './components/InterviewScreen';
import FeedbackReport from './components/FeedbackReport';
import { startInterview, generateFeedback } from './services/geminiService';
import { LogoIcon } from './components/Icons';
import { translations } from './utils/translations';
import LanguageSelector from './components/LanguageSelector';

type TranslationKey = keyof (typeof translations)['en'];

function App() {
  const [phase, setPhase] = useState<InterviewPhase>(InterviewPhase.SETUP);
  const [interviewData, setInterviewData] = useState<InterviewData | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [geminiChat, setGeminiChat] = useState<Chat | null>(null);
  const [feedback, setFeedback] = useState<FeedbackReportData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState('en');

  const t = useCallback((key: TranslationKey): string => {
    return translations[language]?.[key] || translations.en[key];
  }, [language]);

  const handleStartInterview = useCallback(async (data: InterviewData) => {
    setIsLoading(true);
    setError(null);
    setInterviewData(data);
    try {
      const { personaIntro, chat } = await startInterview(data, language);
      setGeminiChat(chat);
      setChatHistory([{ role: 'interviewer', content: personaIntro }]);
      setPhase(InterviewPhase.INTERVIEW);
    } catch (e) {
      console.error(e);
      setError(t('errorStartInterview'));
    } finally {
      setIsLoading(false);
    }
  }, [language, t]);

  const handleSendMessage = useCallback(async (message: string) => {
    if (!geminiChat || isStreaming) return;

    const isEnding = message.toLowerCase().trim() === 'end interview';
    const userMessage: ChatMessage = { role: 'user', content: message };
    setChatHistory(prev => [...prev, userMessage]);

    if (isEnding) {
      setPhase(InterviewPhase.FEEDBACK);
      return;
    }

    setIsStreaming(true);
    setError(null);
    try {
      const stream = await geminiChat.sendMessageStream({ message });
      let aiResponse = '';
      setChatHistory(prev => [...prev, { role: 'interviewer', content: '' }]);

      for await (const chunk of stream) {
        aiResponse += chunk.text;
        setChatHistory(prev => {
          const newHistory = [...prev];
          newHistory[newHistory.length - 1].content = aiResponse;
          return newHistory;
        });
      }
    } catch (e) {
      console.error(e);
      setError(t('errorGeneric'));
      setChatHistory(prev => prev.slice(0, -1)); // Remove user message if AI fails
    } finally {
      setIsStreaming(false);
    }
  }, [geminiChat, isStreaming, t]);

  useEffect(() => {
    if (phase === InterviewPhase.FEEDBACK && !feedback && !isLoading) {
      const generate = async () => {
        setIsLoading(true);
        setError(null);
        if (!interviewData || chatHistory.length === 0) {
          setError(t('errorMissingData'));
          setIsLoading(false);
          setPhase(InterviewPhase.SETUP);
          return;
        }
        try {
          const finalTranscript = chatHistory;
          const report = await generateFeedback(interviewData, finalTranscript, language);
          setFeedback(report);
        } catch (e) {
          console.error(e);
          setError(t('errorFeedback'));
        } finally {
          setIsLoading(false);
        }
      };
      generate();
    }
  }, [phase, feedback, interviewData, chatHistory, isLoading, language, t]);


  const handleReset = useCallback(() => {
    setPhase(InterviewPhase.SETUP);
    setInterviewData(null);
    setChatHistory([]);
    setGeminiChat(null);
    setFeedback(null);
    setIsLoading(false);
    setIsStreaming(false);
    setError(null);
  }, []);

  const renderContent = () => {
    switch (phase) {
      case InterviewPhase.INTERVIEW:
        return (
          <InterviewScreen
            chatHistory={chatHistory}
            onSendMessage={handleSendMessage}
            isStreaming={isStreaming}
            t={t}
          />
        );
      case InterviewPhase.FEEDBACK:
        return (
          <FeedbackReport
            report={feedback}
            isLoading={isLoading}
            error={error}
            onReset={handleReset}
            t={t}
          />
        );
      case InterviewPhase.SETUP:
      default:
        return (
          <SetupForm
            onStart={handleStartInterview}
            isLoading={isLoading}
            error={error}
            t={t}
          />
        );
    }
  };

  return (
    <div className="relative flex flex-col items-center min-h-screen text-gray-100 p-4 font-sans">
       <div className="absolute top-6 right-6 z-10">
          <LanguageSelector
              language={language}
              onLanguageChange={setLanguage}
              disabled={isLoading || isStreaming}
          />
       </div>

      {phase !== InterviewPhase.SETUP && (
        <header className="w-full max-w-4xl mx-auto flex items-center justify-center py-6">
          <div className="flex items-center">
              <LogoIcon className="w-10 h-10 mr-4 text-indigo-400" />
              <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
                HireMind AI
              </h1>
          </div>
        </header>
      )}
      <main className="w-full flex-grow flex flex-col items-center justify-center py-8">
        <div className="w-full max-w-3xl bg-gray-800 border border-gray-700/50 rounded-2xl shadow-2xl p-6 md:p-8 flex-grow flex flex-col">
            {renderContent()}
        </div>
      </main>
       <footer className="text-center py-4 text-gray-500 text-sm">
        <p>{t('footerText')}</p>
      </footer>
    </div>
  );
}

export default App;