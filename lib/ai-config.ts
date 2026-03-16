/**
 * AI Configuration & Provider Setup
 * Handles initialization of Google Generative AI with proper error handling
 */

import { createGoogleGenerativeAI } from '@ai-sdk/google';

// Validate API Key at module load
const getApiKey = (): string => {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  
  if (!key) {
    console.error(
      '❌ CRITICAL: No Gemini API key found!\n' +
      'Please set either GEMINI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY\n' +
      'Get your key from: https://aistudio.google.com/app/apikey'
    );
  }
  
  return key || '';
};

const apiKey = getApiKey();

/**
 * Initialize Google Generative AI provider
 * This is called once at module load
 */
export const initializeGoogleProvider = () => {
  if (!apiKey) {
    throw new Error(
      'AI provider initialization failed: No API key provided. ' +
      'Set GEMINI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY environment variable.'
    );
  }

  try {
    return createGoogleGenerativeAI({
      apiKey,
      defaultHeaders: {
        'User-Agent': 'EduSync-AI-Client/1.0',
      },
    });
  } catch (error) {
    console.error('Failed to initialize Google AI provider:', error);
    throw error;
  }
};

/**
 * Get the best available Gemini model with fallback logic
 * Priority: Gemini 2.5 Flash > Gemini 2.5 Pro > Gemini 2.0 Flash
 */
export const selectBestModel = (provider: ReturnType<typeof createGoogleGenerativeAI>) => {
  // Primary choice: Gemini 2.5 Flash (best balance of speed and quality)
  return provider('gemini-2.5-flash');
};

/**
 * Alternative models for fallback scenarios
 */
export const getAlternativeModels = (provider: ReturnType<typeof createGoogleGenerativeAI>) => [
  provider('gemini-2.5-pro'), // More powerful but slower
  provider('gemini-2.0-flash'), // Stable fallback
];

/**
 * Check if API key is available
 */
export const isAIAvailable = (): boolean => {
  return !!apiKey;
};

/**
 * Get API key status (useful for debugging)
 */
export const getAIStatus = () => {
  return {
    available: isAIAvailable(),
    configured: !!apiKey,
    provider: 'Google Generative AI (Gemini)',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    environment: process.env.NODE_ENV,
  };
};
