import { apiRequest } from "./api-client";

export interface RubricBreakdownItem {
  criterion: string;
  matched: boolean;
  score: number;
  maxScore: number;
  note: string;
}

export interface AiGradingResult {
  score: number;
  maxScore: number;
  gradeLetter: string;
  confidence: number;
  summaryFeedback: string;
  strengths: string[];
  improvements: string[];
  rubricBreakdown: RubricBreakdownItem[];
  plagiarismRisk: "rendah" | "sedang" | "tinggi";
  similarityPercent: number;
  engine: string;
  gradedAt: string;
}

export interface GuruTaskItem {
  id: string;
  teacherId: string;
  teacherName: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  title: string;
  description: string;
  answerKey: string;
  dueDate: string;
  maxScore: number;
  status: "aktif" | "ditutup";
  createdAt: string;
  updatedAt: string;
  stats: {
    totalStudents: number;
    submittedCount: number;
    pendingGradeCount: number;
    gradedCount: number;
    sharedCount: number;
    unsharedCount: number;
    aiGradedCount: number;
    averageScore: number | null;
  };
}

export interface StudentSubmissionDetail {
  id: string;
  taskId: string;
  studentId: string;
  studentName: string;
  studentNis: string;
  answerText: string;
  attachmentUrl: string;
  notes: string;
  submittedAt: string;
  isLate: boolean;
  status: "dikumpulkan" | "dinilai";
  gradingMode: "ai" | "manual";
  aiGrading: AiGradingResult | null;
  finalScore: number | null;
  teacherFeedback: string;
  gradedAt: string | null;
  isGradeShared: boolean;
  sharedAt: string | null;
  updatedAt: string;
}

export interface TaskSubmissionStudentRow {
  studentId: string;
  profileId: string;
  nis: string;
  studentName: string;
  studentEmail: string;
  submissionStatus: "belum_dikumpulkan" | "dikumpulkan" | "dinilai";
  submission: StudentSubmissionDetail | null;
}

export interface GuruTaskSubmissionsResponse {
  task: Omit<GuruTaskItem, "stats">;
  students: TaskSubmissionStudentRow[];
}

export function fetchGuruTasks(signal?: AbortSignal): Promise<GuruTaskItem[]> {
  return apiRequest<GuruTaskItem[]>("/api/guru/tasks", { signal });
}

export function createGuruTaskApi(payload: {
  classId: string;
  subjectId: string;
  title: string;
  description: string;
  answerKey?: string;
  dueDate: string;
  maxScore: number;
}) {
  return apiRequest<GuruTaskItem>("/api/guru/tasks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateGuruTaskApi(
  taskId: string,
  payload: {
    title?: string;
    description?: string;
    answerKey?: string;
    dueDate?: string;
    maxScore?: number;
    status?: "aktif" | "ditutup";
  },
) {
  return apiRequest<GuruTaskItem>(
    `/api/guru/tasks/${encodeURIComponent(taskId)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
}

export function deleteGuruTaskApi(taskId: string) {
  return apiRequest<{ id: string; message: string }>(
    `/api/guru/tasks/${encodeURIComponent(taskId)}`,
    { method: "DELETE" },
  );
}

export function fetchGuruTaskSubmissions(
  taskId: string,
  signal?: AbortSignal,
): Promise<GuruTaskSubmissionsResponse> {
  return apiRequest<GuruTaskSubmissionsResponse>(
    `/api/guru/tasks/${encodeURIComponent(taskId)}/submissions`,
    { signal },
  );
}

export function runAiGradeSubmissionApi(taskId: string, studentId: string) {
  return apiRequest<StudentSubmissionDetail>(
    `/api/guru/tasks/${encodeURIComponent(taskId)}/submissions/${encodeURIComponent(studentId)}/ai-grade`,
    { method: "POST" },
  );
}

export function runAiGradeAllSubmissionsApi(taskId: string) {
  return apiRequest<{ gradedCount: number; results: StudentSubmissionDetail[] }>(
    `/api/guru/tasks/${encodeURIComponent(taskId)}/ai-grade-all`,
    { method: "POST" },
  );
}

export function finalizeGuruGradeApi(
  taskId: string,
  studentId: string,
  payload: {
    score: number;
    teacherFeedback: string;
    gradingMode?: "ai" | "manual";
    shareToStudent?: boolean;
  },
) {
  return apiRequest<StudentSubmissionDetail>(
    `/api/guru/tasks/${encodeURIComponent(taskId)}/submissions/${encodeURIComponent(studentId)}/grade`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
}

export function toggleShareSingleGradeApi(
  taskId: string,
  studentId: string,
  share: boolean,
) {
  return apiRequest<StudentSubmissionDetail>(
    `/api/guru/tasks/${encodeURIComponent(taskId)}/submissions/${encodeURIComponent(studentId)}/share`,
    {
      method: "PATCH",
      body: JSON.stringify({ share }),
    },
  );
}

export function shareAllTaskGradesApi(taskId: string) {
  return apiRequest<{ sharedCount: number }>(
    `/api/guru/tasks/${encodeURIComponent(taskId)}/share-all`,
    { method: "POST" },
  );
}
