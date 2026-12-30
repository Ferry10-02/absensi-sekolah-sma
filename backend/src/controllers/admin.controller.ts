import type { NextFunction, Request, Response } from "express";
import {
  createAdminAssignment,
  createAdminClass,
  createAdminSchedule,
  createAdminStudent,
  createAdminSubject,
  createAdminTeacher,
  deleteAdminAssignment,
  deleteAdminClass,
  deleteAdminSchedule,
  deleteAdminStudent,
  deleteAdminSubject,
  deleteAdminTeacher,
  getAdminDashboard,
  getAdminProfile,
  listAdminClasses,
  listAdminSchedules,
  listAdminStudents,
  listAdminSubjects,
  listAdminTeachers,
  resetAdminStudentPassword,
  resetAdminTeacherPassword,
  updateAdminClass,
  updateAdminProfile,
  updateAdminSchedule,
  updateAdminStudent,
  updateAdminSubject,
  updateAdminTeacher,
} from "../services/admin.service.js";
import { recordAuditLog } from "../services/audit.service.js";
import { sendSuccess } from "../utils/response.js";

export async function adminDashboardController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as {
      range: "7d" | "30d" | "custom";
      startDate?: string;
      endDate?: string;
    };
    const data = await getAdminDashboard(query);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function listAdminTeachersController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      search: string;
      status: "ALL" | "aktif" | "nonaktif";
    };
    const result = await listAdminTeachers(query);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function createAdminTeacherController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const created = await createAdminTeacher(req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_CREATE_TEACHER",
      entityType: "teachers",
      entityId: created.id,
      metadata: { nip: created.nip, email: created.email },
    });
    sendSuccess(res, created, {
      statusCode: 201,
      message: "Data guru baru berhasil dibuat.",
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminTeacherController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await updateAdminTeacher(req.params.id, req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_UPDATE_TEACHER",
      entityType: "teachers",
      entityId: updated.id,
    });
    sendSuccess(res, updated, {
      message: "Data guru berhasil diperbarui.",
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminTeacherController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await deleteAdminTeacher(req.params.id);
    await recordAuditLog({
      req,
      action: "ADMIN_DELETE_TEACHER",
      entityType: "teachers",
      entityId: result.id,
      metadata: { mode: result.mode },
    });
    sendSuccess(res, result, { message: result.message });
  } catch (err) {
    next(err);
  }
}

export async function listAdminStudentsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      search: string;
      classId?: string;
      grade: "ALL" | "X" | "XI" | "XII";
    };
    const result = await listAdminStudents(query);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function createAdminStudentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const created = await createAdminStudent(req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_CREATE_STUDENT",
      entityType: "students",
      entityId: created.id,
      metadata: { nis: created.nis, email: created.email, classId: created.classId },
    });
    sendSuccess(res, created, {
      statusCode: 201,
      message: "Data siswa berhasil ditambahkan dan akun mobile langsung aktif.",
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminStudentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await updateAdminStudent(req.params.id, req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_UPDATE_STUDENT",
      entityType: "students",
      entityId: updated.id,
    });
    sendSuccess(res, updated, {
      message: "Data siswa berhasil diperbarui.",
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminStudentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await deleteAdminStudent(req.params.id);
    await recordAuditLog({
      req,
      action: "ADMIN_DELETE_STUDENT",
      entityType: "students",
      entityId: result.id,
      metadata: { mode: result.mode },
    });
    sendSuccess(res, result, { message: result.message });
  } catch (err) {
    next(err);
  }
}

export async function listAdminClassesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      search: string;
      grade: "ALL" | "X" | "XI" | "XII";
      academicYear?: string;
    };
    const result = await listAdminClasses(query);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function createAdminClassController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const created = await createAdminClass(req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_CREATE_CLASS",
      entityType: "classes",
      entityId: created.id,
      metadata: { code: created.code, name: created.name },
    });
    sendSuccess(res, created, {
      statusCode: 201,
      message: "Data kelas baru berhasil ditambahkan.",
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminClassController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await updateAdminClass(req.params.id, req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_UPDATE_CLASS",
      entityType: "classes",
      entityId: updated.id,
    });
    sendSuccess(res, updated, {
      message: "Data kelas berhasil diperbarui.",
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminClassController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await deleteAdminClass(req.params.id);
    await recordAuditLog({
      req,
      action: "ADMIN_DELETE_CLASS",
      entityType: "classes",
      entityId: result.id,
      metadata: { mode: result.mode },
    });
    sendSuccess(res, result, { message: result.message });
  } catch (err) {
    next(err);
  }
}

export async function listAdminSubjectsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      search: string;
      category: "ALL" | "Wajib" | "Peminatan" | "Muatan Lokal";
    };
    const result = await listAdminSubjects(query);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function createAdminSubjectController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const created = await createAdminSubject(req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_CREATE_SUBJECT",
      entityType: "subjects",
      entityId: created.id,
      metadata: { code: created.code, name: created.name },
    });
    sendSuccess(res, created, {
      statusCode: 201,
      message: "Mata pelajaran baru berhasil ditambahkan.",
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminSubjectController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await updateAdminSubject(req.params.id, req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_UPDATE_SUBJECT",
      entityType: "subjects",
      entityId: updated.id,
    });
    sendSuccess(res, updated, {
      message: "Mata pelajaran berhasil diperbarui.",
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminSubjectController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await deleteAdminSubject(req.params.id);
    await recordAuditLog({
      req,
      action: "ADMIN_DELETE_SUBJECT",
      entityType: "subjects",
      entityId: result.id,
      metadata: { mode: result.mode },
    });
    sendSuccess(res, result, { message: result.message });
  } catch (err) {
    next(err);
  }
}

export async function listAdminSchedulesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      search: string;
      dayName: "ALL" | "Senin" | "Selasa" | "Rabu" | "Kamis" | "Jumat" | "Sabtu";
      classId?: string;
      teacherId?: string;
    };
    const result = await listAdminSchedules(query);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function createAdminScheduleController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const created = await createAdminSchedule(req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_CREATE_SCHEDULE",
      entityType: "schedules",
      entityId: created.id,
    });
    sendSuccess(res, created, {
      statusCode: 201,
      message:
        "Jadwal berhasil ditambahkan dan otomatis tersinkron ke Portal Guru & Mobile Siswa.",
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminScheduleController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await updateAdminSchedule(req.params.id, req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_UPDATE_SCHEDULE",
      entityType: "schedules",
      entityId: updated.id,
    });
    sendSuccess(res, updated, {
      message: "Jadwal pelajaran berhasil diperbarui.",
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminScheduleController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await deleteAdminSchedule(req.params.id);
    await recordAuditLog({
      req,
      action: "ADMIN_DELETE_SCHEDULE",
      entityType: "schedules",
      entityId: result.id,
    });
    sendSuccess(res, result, { message: result.message });
  } catch (err) {
    next(err);
  }
}

export async function createAdminAssignmentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const created = await createAdminAssignment(req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_CREATE_ASSIGNMENT",
      entityType: "teacher_assignments",
      entityId: created.id,
    });
    sendSuccess(res, created, {
      statusCode: 201,
      message: "Penugasan guru berhasil ditambahkan dan langsung muncul di Web Guru.",
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminAssignmentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await deleteAdminAssignment(req.params.id);
    await recordAuditLog({
      req,
      action: "ADMIN_DELETE_ASSIGNMENT",
      entityType: "teacher_assignments",
      entityId: result.id,
    });
    sendSuccess(res, result, { message: result.message });
  } catch (err) {
    next(err);
  }
}

export async function getAdminProfileController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const profile = await getAdminProfile(req.user!.id);
    sendSuccess(res, profile);
  } catch (err) {
    next(err);
  }
}

export async function updateAdminProfileController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await updateAdminProfile(req.user!.id, req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_UPDATE_PROFILE",
      entityType: "profiles",
      entityId: req.user!.id,
    });
    sendSuccess(res, updated, {
      message: "Profil administrator berhasil diperbarui.",
    });
  } catch (err) {
    next(err);
  }
}

export async function resetAdminStudentPasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { newPassword } = req.body as { newPassword: string };
    const result = await resetAdminStudentPassword(req.params.id, newPassword);
    await recordAuditLog({
      req,
      action: "ADMIN_RESET_STUDENT_PASSWORD",
      entityType: "students",
      entityId: result.studentId,
      metadata: { email: result.email },
    });
    sendSuccess(res, result, { message: result.message });
  } catch (err) {
    next(err);
  }
}

export async function resetAdminTeacherPasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { newPassword } = req.body as { newPassword: string };
    const result = await resetAdminTeacherPassword(req.params.id, newPassword);
    await recordAuditLog({
      req,
      action: "ADMIN_RESET_TEACHER_PASSWORD",
      entityType: "teachers",
      entityId: result.teacherId,
      metadata: { email: result.email },
    });
    sendSuccess(res, result, { message: result.message });
  } catch (err) {
    next(err);
  }
}
