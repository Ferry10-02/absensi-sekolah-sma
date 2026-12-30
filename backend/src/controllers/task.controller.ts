import type { NextFunction, Request, Response } from "express";
import {
  aiGradeAllSubmissions,
  aiGradeSingleSubmission,
  createGuruTask,
  deleteGuruTask,
  finalizeGuruGrade,
  getGuruTaskSubmissions,
  listGuruTasks,
  listSiswaTasks,
  shareAllTaskGrades,
  submitSiswaTask,
  toggleShareSingleGrade,
  updateGuruTask,
} from "../services/task.service.js";
import { unauthorized } from "../utils/app-error.js";
import { sendSuccess } from "../utils/response.js";

function requireTeacher(req: Request): { teacherId: string; profileId: string } {
  if (!req.user?.teacherId) {
    throw unauthorized("Akun guru belum terhubung dengan profil pendidik.");
  }
  return { teacherId: req.user.teacherId, profileId: req.user.id };
}

function requireStudent(req: Request): {
  studentId: string;
  profileId: string;
  classId: string;
} {
  if (!req.user?.studentId || !req.user?.studentClassId) {
    throw unauthorized("Akun siswa belum terdaftar pada kelas aktif.");
  }
  return {
    studentId: req.user.studentId,
    profileId: req.user.id,
    classId: req.user.studentClassId,
  };
}

// ---------- GURU CONTROLLERS ----------

export async function listGuruTasksController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacher(req);
    const data = await listGuruTasks(teacherId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function createGuruTaskController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId, profileId } = requireTeacher(req);
    const created = await createGuruTask(teacherId, profileId, req.body);
    sendSuccess(res, created, {
      statusCode: 201,
      message:
        "Tugas baru berhasil dibuat dan langsung terkirim ke aplikasi Mobile Siswa.",
    });
  } catch (err) {
    next(err);
  }
}

export async function updateGuruTaskController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacher(req);
    const updated = await updateGuruTask(teacherId, req.params.id, req.body);
    sendSuccess(res, updated, { message: "Tugas berhasil diperbarui." });
  } catch (err) {
    next(err);
  }
}

export async function deleteGuruTaskController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacher(req);
    const result = await deleteGuruTask(teacherId, req.params.id);
    sendSuccess(res, result, { message: result.message });
  } catch (err) {
    next(err);
  }
}

export async function getGuruTaskSubmissionsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacher(req);
    const data = await getGuruTaskSubmissions(teacherId, req.params.id);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function aiGradeSubmissionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId, profileId } = requireTeacher(req);
    const result = await aiGradeSingleSubmission(
      teacherId,
      profileId,
      req.params.id,
      req.params.studentId,
    );
    sendSuccess(res, result, {
      message: "Koreksi AI berhasil dijalankan.",
    });
  } catch (err) {
    next(err);
  }
}

export async function aiGradeAllSubmissionsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId, profileId } = requireTeacher(req);
    const result = await aiGradeAllSubmissions(
      teacherId,
      profileId,
      req.params.id,
    );
    sendSuccess(res, result, {
      message:
        result.gradedCount > 0
          ? `AI berhasil menganalisis ${result.gradedCount} pengumpulan tugas.`
          : "Tidak ada pengumpulan baru yang perlu dikoreksi AI.",
    });
  } catch (err) {
    next(err);
  }
}

export async function finalizeGuruGradeController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId, profileId } = requireTeacher(req);
    const result = await finalizeGuruGrade(
      teacherId,
      profileId,
      req.params.id,
      req.params.studentId,
      req.body,
    );
    sendSuccess(res, result, {
      message: result.isGradeShared
        ? "Nilai dikonfirmasi & langsung dibagikan ke HP siswa."
        : "Draft nilai berhasil disimpan (belum dibagikan ke siswa).",
    });
  } catch (err) {
    next(err);
  }
}

export async function toggleShareSingleGradeController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId, profileId } = requireTeacher(req);
    const { share } = req.body as { share: boolean };
    const result = await toggleShareSingleGrade(
      teacherId,
      profileId,
      req.params.id,
      req.params.studentId,
      share,
    );
    sendSuccess(res, result, {
      message: share
        ? "Nilai berhasil dikonfirmasi & dibagikan ke HP siswa."
        : "Share nilai ditarik kembali (siswa tidak melihat nilai sementara).",
    });
  } catch (err) {
    next(err);
  }
}

export async function shareAllTaskGradesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId, profileId } = requireTeacher(req);
    const result = await shareAllTaskGrades(
      teacherId,
      profileId,
      req.params.id,
    );
    sendSuccess(res, result, {
      message:
        result.sharedCount > 0
          ? `Berhasil mengonfirmasi & membagikan nilai untuk ${result.sharedCount} siswa sekaligus.`
          : "Semua jawaban yang masuk sudah dibagikan ke siswa.",
    });
  } catch (err) {
    next(err);
  }
}

// ---------- SISWA CONTROLLERS ----------

export async function listSiswaTasksController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { studentId, classId } = requireStudent(req);
    const data = await listSiswaTasks(studentId, classId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function submitSiswaTaskController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { studentId, profileId, classId } = requireStudent(req);
    const result = await submitSiswaTask(
      studentId,
      profileId,
      classId,
      req.params.id,
      req.body,
    );
    sendSuccess(res, result, {
      statusCode: 201,
      message: "Tugas berhasil dikumpulkan ke guru.",
    });
  } catch (err) {
    next(err);
  }
}
