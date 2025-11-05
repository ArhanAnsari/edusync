/**
 * AI Utilities for EduSync
 * Completely rewritten for reliability and robustness
 * Powered by Google Generative AI (Gemini) via Vercel AI SDK
 */

import { generateText, generateObject, streamText, LanguageModel } from 'ai';
import { z } from 'zod';
import { initializeGoogleProvider, selectBestModel, isAIAvailable } from './ai-config';

// Initialize provider once at module load
let provider: ReturnType<typeof initializeGoogleProvider> | null = null;
let model: LanguageModel | null = null;

/**
 * Initialize AI provider and model with error handling
 */
const initializeAI = () => {
  if (model) return model; // Already initialized
  
  if (!isAIAvailable()) {
    throw new Error(
      'AI service not configured. Missing GEMINI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY. ' +
      'Get your API key from https://aistudio.google.com/app/apikey'
    );
  }

  try {
    provider = initializeGoogleProvider();
    model = selectBestModel(provider);
    console.log('✅ AI provider and model initialized successfully');
    return model;
  } catch (error) {
    console.error('❌ Failed to initialize AI:', error);
    throw error;
  }
};

/**
 * Get the current model, initializing if needed
 */
const getModel = (): LanguageModel => {
  if (!model) {
    return initializeAI();
  }
  return model;
};

/**
 * Error handler for AI operations
 */
const handleAIError = (error: any, operationName: string): Error => {
  const errorMessage = error?.message || String(error) || 'Unknown error';
  const errorLower = errorMessage.toLowerCase();

  console.error(`❌ AI Error in ${operationName}:`, error);

  // Authentication errors
  if (errorLower.includes('api key') || errorLower.includes('401') || errorLower.includes('unauthorized')) {
    return new Error(
      'AI authentication failed. Please check your API key. ' +
      'Visit https://aistudio.google.com/app/apikey to get a valid key.'
    );
  }

  // Rate limiting
  if (errorLower.includes('rate limit') || errorLower.includes('429') || errorLower.includes('quota')) {
    return new Error(
      'AI service rate limit exceeded. Please wait a moment and try again.'
    );
  }

  // Timeout errors
  if (errorLower.includes('timeout') || errorLower.includes('deadline')) {
    return new Error(
      'AI service response timeout. Please try again with a simpler request.'
    );
  }

  // Safety/content filter
  if (errorLower.includes('safety') || errorLower.includes('block') || errorLower.includes('harmful')) {
    return new Error(
      'Your request was blocked by safety filters. Please modify your request and try again.'
    );
  }

  // Model errors
  if (errorLower.includes('model') || errorLower.includes('not found') || errorLower.includes('not available')) {
    return new Error(
      'AI model temporarily unavailable. Please try again in a moment.'
    );
  }

  // Schema/validation errors
  if (errorLower.includes('schema') || errorLower.includes('validation') || errorLower.includes('properties')) {
    return new Error(
      'AI response validation failed. Please try again with a different request.'
    );
  }

  // Connection errors
  if (errorLower.includes('connection') || errorLower.includes('network') || errorLower.includes('fetch')) {
    return new Error(
      'Network error connecting to AI service. Please check your internet connection and try again.'
    );
  }

  // Default error
  return new Error(
    `AI service error: ${errorMessage}. Please try again later.`
  );
};

// ============================================
// TYPE DEFINITIONS
// ============================================

export interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  points: number;
}

export interface AssignmentSuggestion {
  title: string;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  estimatedTime: string;
  learningObjectives: string[];
  suggestedDeadline: string;
}

export interface GradingFeedback {
  score: number;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
  overallComment: string;
}

export interface ContentSummary {
  mainPoints: string[];
  keyTakeaways: string[];
  summary: string;
  relatedTopics: string[];
}

export interface StudyRecommendation {
  topic: string;
  reason: string;
  priority: 'high' | 'medium' | 'low';
  resources: string[];
  estimatedTime: string;
}

// ============================================
// QUIZ GENERATION (Most Important!)
// ============================================

const quizQuestionSchema = z.object({
  question: z.string().min(10, 'Question must be at least 10 characters'),
  options: z.array(z.string()).length(4),
  correctAnswer: z.number().min(0).max(3),
  explanation: z.string().min(20, 'Explanation required'),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  points: z.number().positive(),
});

const quizSchema = z.object({
  questions: z.array(quizQuestionSchema).min(1),
});

export async function generateQuizQuestions(
  topic: string,
  numberOfQuestions: number = 5,
  difficulty: 'easy' | 'medium' | 'hard' = 'medium'
): Promise<QuizQuestion[]> {
  if (!topic || topic.trim().length === 0) {
    throw new Error('Topic cannot be empty');
  }

  if (numberOfQuestions < 1 || numberOfQuestions > 20) {
    throw new Error('Number of questions must be between 1 and 20');
  }

  try {
    const currentModel = getModel();

    const { object } = await generateObject({
      model: currentModel,
      schema: quizSchema,
      prompt: `Generate exactly ${numberOfQuestions} ${difficulty} multiple-choice quiz questions about "${topic}".

IMPORTANT REQUIREMENTS:
- Each question MUST have exactly 4 answer options
- Only ONE correct answer per question
- Provide clear explanations for correct answers
- Difficulty levels:
  * easy = 5 points (basic recall)
  * medium = 10 points (understanding)
  * hard = 15 points (analysis/application)
- Make questions educational and clear
- Avoid trick questions or ambiguous wording
- Questions should be suitable for students

Format: Return a JSON object with a "questions" array containing exactly ${numberOfQuestions} questions.`,
      temperature: 0.7,
      maxTokens: 2000,
    });

    if (!object?.questions || object.questions.length === 0) {
      throw new Error('No valid quiz questions were generated. Please try again.');
    }

    return object.questions;
  } catch (error) {
    throw handleAIError(error, 'generateQuizQuestions');
  }
}

// ============================================
// ASSIGNMENT SUGGESTIONS
// ============================================

const assignmentSchema = z.object({
  suggestions: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
      estimatedTime: z.string(),
      learningObjectives: z.array(z.string()),
      suggestedDeadline: z.string(),
    })
  ),
});

export async function generateAssignmentSuggestions(
  topic: string,
  studentLevel: string = 'intermediate',
  numberOfSuggestions: number = 3
): Promise<AssignmentSuggestion[]> {
  if (!topic || topic.trim().length === 0) {
    throw new Error('Topic cannot be empty');
  }

  try {
    const currentModel = getModel();

    const { object } = await generateObject({
      model: currentModel,
      schema: assignmentSchema,
      prompt: `Generate ${numberOfSuggestions} practical assignment suggestions for ${studentLevel} level students learning about "${topic}".

Requirements:
- Create hands-on, practical assignments
- Include 3-4 clear learning objectives per assignment
- Provide detailed descriptions (2-3 sentences)
- Suggest realistic completion times
- Make assignments progressive in difficulty
- Include real-world applications
- Assignments should promote active learning`,
      temperature: 0.7,
      maxTokens: 1500,
    });

    if (!object?.suggestions || object.suggestions.length === 0) {
      throw new Error('No suggestions were generated. Please try again.');
    }

    return object.suggestions;
  } catch (error) {
    throw handleAIError(error, 'generateAssignmentSuggestions');
  }
}

// ============================================
// GRADING ASSISTANCE
// ============================================

const gradingSchema = z.object({
  score: z.number().min(0).max(100),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()),
  suggestions: z.array(z.string()),
  overallComment: z.string(),
});

export async function getGradingFeedback(
  assignmentPrompt: string,
  studentSubmission: string,
  rubric?: string
): Promise<GradingFeedback> {
  if (!assignmentPrompt || assignmentPrompt.trim().length === 0) {
    throw new Error('Assignment prompt cannot be empty');
  }

  if (!studentSubmission || studentSubmission.trim().length === 0) {
    throw new Error('Student submission cannot be empty');
  }

  try {
    const currentModel = getModel();

    const { object } = await generateObject({
      model: currentModel,
      schema: gradingSchema,
      prompt: `Analyze this student submission and provide constructive grading feedback.

Assignment Prompt:
${assignmentPrompt}

Student Submission:
${studentSubmission}

${rubric ? `Grading Rubric:\n${rubric}` : 'Provide fair evaluation based on standard educational criteria'}

Requirements:
- Be supportive and educational
- Identify 3-5 specific strengths
- Identify 2-4 areas for improvement
- Provide 2-3 actionable suggestions
- Write an encouraging overall comment
- Score out of 100 based on quality and effort
- Focus on helping the student improve`,
      temperature: 0.5,
      maxTokens: 1000,
    });

    if (!object || object.score === undefined) {
      throw new Error('Failed to generate grading feedback. Please try again.');
    }

    return object;
  } catch (error) {
    throw handleAIError(error, 'getGradingFeedback');
  }
}

// ============================================
// CONTENT SUMMARIZATION
// ============================================

const summarySchema = z.object({
  mainPoints: z.array(z.string()),
  keyTakeaways: z.array(z.string()),
  summary: z.string(),
  relatedTopics: z.array(z.string()),
});

export async function summarizeContent(
  content: string,
  contentType: 'article' | 'video-transcript' | 'lecture-notes' | 'textbook' = 'article'
): Promise<ContentSummary> {
  if (!content || content.trim().length === 0) {
    throw new Error('Content cannot be empty');
  }

  try {
    const currentModel = getModel();

    const { object } = await generateObject({
      model: currentModel,
      schema: summarySchema,
      prompt: `Summarize this ${contentType} for students.

Content:
${content}

Requirements:
- Extract 4-6 main points
- Identify 3-5 key takeaways
- Write a 2-3 sentence concise summary
- Suggest 3-4 related topics to explore
- Make it educational and easy to understand
- Focus on what matters most for learning`,
      temperature: 0.7,
      maxTokens: 1000,
    });

    if (!object || !object.summary) {
      throw new Error('Failed to generate summary. Please try again.');
    }

    return object;
  } catch (error) {
    throw handleAIError(error, 'summarizeContent');
  }
}

// ============================================
// STUDY RECOMMENDATIONS
// ============================================

const recommendationSchema = z.object({
  recommendations: z.array(
    z.object({
      topic: z.string(),
      reason: z.string(),
      priority: z.enum(['high', 'medium', 'low']),
      resources: z.array(z.string()),
      estimatedTime: z.string(),
    })
  ),
});

export async function getStudyRecommendations(
  studentContext: {
    currentTopics: string[];
    strugglingWith?: string[];
    interests?: string[];
    upcomingTests?: string[];
  }
): Promise<StudyRecommendation[]> {
  if (!studentContext.currentTopics || studentContext.currentTopics.length === 0) {
    throw new Error('Current topics are required');
  }

  try {
    const currentModel = getModel();

    const { object } = await generateObject({
      model: currentModel,
      schema: recommendationSchema,
      prompt: `Generate personalized study recommendations.

Student Profile:
- Current Topics: ${studentContext.currentTopics.join(', ')}
${studentContext.strugglingWith ? `- Struggling With: ${studentContext.strugglingWith.join(', ')}` : ''}
${studentContext.interests ? `- Interests: ${studentContext.interests.join(', ')}` : ''}
${studentContext.upcomingTests ? `- Upcoming Tests: ${studentContext.upcomingTests.join(', ')}` : ''}

Requirements:
- Provide 3-5 specific, actionable recommendations
- Prioritize based on tests and struggles
- Include practical resources
- Suggest realistic time commitments
- Make recommendations motivating`,
      temperature: 0.7,
      maxTokens: 1200,
    });

    if (!object?.recommendations || object.recommendations.length === 0) {
      throw new Error('Failed to generate recommendations. Please try again.');
    }

    return object.recommendations;
  } catch (error) {
    throw handleAIError(error, 'getStudyRecommendations');
  }
}

// ============================================
// CONCEPT EXPLANATION
// ============================================

export async function explainConcept(
  concept: string,
  context?: string,
  level: 'simple' | 'detailed' | 'advanced' = 'detailed'
): Promise<string> {
  if (!concept || concept.trim().length === 0) {
    throw new Error('Concept cannot be empty');
  }

  try {
    const currentModel = getModel();

    const { text } = await generateText({
      model: currentModel,
      prompt: `Explain the concept of "${concept}" in a ${level} way${context ? ` in the context of ${context}` : ''}.

Guidelines by level:
- Simple: Use everyday language, analogies, simple examples. For beginners.
- Detailed: Comprehensive with examples, use cases, and clarifications.
- Advanced: Include technical details, edge cases, theoretical foundations.

Requirements:
- Be educational and engaging
- Use examples relevant to students
- Make it easy to understand
- Clear and well-structured`,
      temperature: 0.7,
      maxTokens: 1500,
    });

    if (!text || text.trim().length === 0) {
      throw new Error('Failed to generate explanation. Please try again.');
    }

    return text;
  } catch (error) {
    throw handleAIError(error, 'explainConcept');
  }
}

// ============================================
// CHAT ASSISTANT (Streaming)
// ============================================

export async function chatWithAssistant(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  systemContext?: string
) {
  if (!messages || messages.length === 0) {
    throw new Error('Messages array is required and must not be empty');
  }

  const systemPrompt = systemContext || `You are an intelligent educational assistant for EduSync, a modern Learning Management System.

Your role:
- Help students understand concepts through clear explanations
- Provide homework help and study guidance
- Explain topics at different difficulty levels
- Ask clarifying questions when needed
- Use examples and analogies
- Encourage active learning

Guidelines:
- Be friendly and supportive
- Use LaTeX for math: $x^2$ or $$\\frac{a}{b}$$
- Use Markdown for formatting
- Never give direct answers - guide the learning
- Celebrate progress and effort
- Stay educational and helpful`;

  try {
    const currentModel = getModel();

    const result = await streamText({
      model: currentModel,
      system: systemPrompt,
      messages,
      temperature: 0.7,
      maxTokens: 1500,
    });

    return result;
  } catch (error) {
    throw handleAIError(error, 'chatWithAssistant');
  }
}

// ============================================
// ANSWER QUESTION
// ============================================

export async function answerQuestion(
  question: string,
  context?: string,
  previousMessages?: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<string> {
  if (!question || question.trim().length === 0) {
    throw new Error('Question cannot be empty');
  }

  try {
    const currentModel = getModel();

    const conversationContext = previousMessages
      ? previousMessages.map((msg) => `${msg.role}: ${msg.content}`).join('\n\n')
      : '';

    const { text } = await generateText({
      model: currentModel,
      prompt: `${conversationContext ? `Previous Conversation:\n${conversationContext}\n\n` : ''}Question: ${question}${context ? `\n\nContext: ${context}` : ''}

Provide a clear, accurate, and educational answer.

Requirements:
- Give a direct answer to the question
- Explain the reasoning
- Include relevant examples if helpful
- Be concise but thorough
- Use student-friendly language
- Encourage further learning`,
      temperature: 0.7,
      maxTokens: 1000,
    });

    if (!text || text.trim().length === 0) {
      throw new Error('Failed to generate answer. Please try again.');
    }

    return text;
  } catch (error) {
    throw handleAIError(error, 'answerQuestion');
  }
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Check if AI service is configured and available
 */
export function isAIConfigured(): boolean {
  return isAIAvailable();
}

/**
 * Get AI service status (for debugging)
 */
export function getAIServiceStatus() {
  return {
    configured: isAIAvailable(),
    modelInitialized: model !== null,
    apiKeySet: !!(process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY),
  };
}

/**
 * Format AI error for user display
 */
export function formatAIError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred with the AI service. Please try again.';
}

/**
 * Truncate text for display
 */
export function truncateText(text: string, maxLength: number = 500): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}
