
export enum InterviewPhase {
  SETUP,
  INTERVIEW,
  FEEDBACK,
}

export interface ChatMessage {
  role: 'user' | 'interviewer';
  content: string;
}

export interface InterviewData {
  companyName: string;
  jobRole: string;
  companyUrl: string;
  gender: string;
}

export interface FeedbackReportData {
  overallAssessment: string;
  keyStrengths: string;
  areasForImprovement: string;
}