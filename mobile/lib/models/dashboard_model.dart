import 'attendance_models.dart';
import 'schedule_model.dart';

class DashboardStudentSummary {
  const DashboardStudentSummary({
    required this.id,
    required this.profileId,
    required this.name,
    required this.email,
    required this.avatarUrl,
    required this.nis,
    required this.nisn,
    required this.classId,
    required this.className,
    required this.grade,
    required this.major,
    required this.room,
    required this.academicYear,
    this.faceEnrollmentStatus = 'belum_daftar',
  });

  final String id;
  final String profileId;
  final String name;
  final String email;
  final String avatarUrl;
  final String nis;
  final String nisn;
  final String classId;
  final String className;
  final String grade;
  final String major;
  final String room;
  final String academicYear;
  final String faceEnrollmentStatus;

  String get initials {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return 'S';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts.first[0]}${parts[1][0]}'.toUpperCase();
  }

  factory DashboardStudentSummary.fromJson(Map<String, dynamic> json) {
    return DashboardStudentSummary(
      id: (json['id'] as String?) ?? '',
      profileId: (json['profileId'] as String?) ?? '',
      name: (json['name'] as String?) ?? '-',
      email: (json['email'] as String?) ?? '-',
      avatarUrl: (json['avatarUrl'] as String?) ?? '',
      nis: (json['nis'] as String?) ?? '-',
      nisn: (json['nisn'] as String?) ?? '-',
      classId: (json['classId'] as String?) ?? '',
      className: (json['className'] as String?) ?? '-',
      grade: (json['grade'] as String?) ?? '',
      major: (json['major'] as String?) ?? '',
      room: (json['room'] as String?) ?? '',
      academicYear: (json['academicYear'] as String?) ?? '2026/2027',
      faceEnrollmentStatus:
          (json['faceEnrollmentStatus'] as String?) ?? 'belum_daftar',
    );
  }
}

class DashboardTodayStatus {
  const DashboardTodayStatus({
    required this.status,
    required this.label,
    required this.activeSessionsCount,
    required this.checkedInTodayCount,
    this.lastCheckInAt,
  });

  final String status;
  final String label;
  final int activeSessionsCount;
  final int checkedInTodayCount;
  final String? lastCheckInAt;

  factory DashboardTodayStatus.fromJson(Map<String, dynamic> json) {
    return DashboardTodayStatus(
      status: (json['status'] as String?) ?? 'belum_ada_sesi',
      label: (json['label'] as String?) ?? 'Belum ada presensi hari ini',
      activeSessionsCount: (json['activeSessionsCount'] as num?)?.toInt() ?? 0,
      checkedInTodayCount: (json['checkedInTodayCount'] as num?)?.toInt() ?? 0,
      lastCheckInAt: json['lastCheckInAt'] as String?,
    );
  }
}

class DashboardStatsSummary {
  const DashboardStatsSummary({
    required this.totalRecords,
    required this.hadir,
    required this.terlambat,
    required this.izin,
    required this.sakit,
    required this.alpa,
    required this.attendancePercentage,
  });

  final int totalRecords;
  final int hadir;
  final int terlambat;
  final int izin;
  final int sakit;
  final int alpa;
  final double attendancePercentage;

  factory DashboardStatsSummary.fromJson(Map<String, dynamic> json) {
    return DashboardStatsSummary(
      totalRecords: (json['totalRecords'] as num?)?.toInt() ?? 0,
      hadir: (json['hadir'] as num?)?.toInt() ?? 0,
      terlambat: (json['terlambat'] as num?)?.toInt() ?? 0,
      izin: (json['izin'] as num?)?.toInt() ?? 0,
      sakit: (json['sakit'] as num?)?.toInt() ?? 0,
      alpa: (json['alpa'] as num?)?.toInt() ?? 0,
      attendancePercentage:
          (json['attendancePercentage'] as num?)?.toDouble() ?? 0,
    );
  }
}

class StudentDashboardData {
  const StudentDashboardData({
    required this.student,
    required this.unreadNotifications,
    required this.todayDate,
    required this.todayDayName,
    required this.todayStatus,
    required this.summary,
    required this.todaySchedules,
    required this.activeSessions,
    required this.recentActivities,
  });

  final DashboardStudentSummary student;
  final int unreadNotifications;
  final String todayDate;
  final String todayDayName;
  final DashboardTodayStatus todayStatus;
  final DashboardStatsSummary summary;
  final List<ScheduleItem> todaySchedules;
  final List<ActiveAttendanceSession> activeSessions;
  final List<AttendanceHistoryItem> recentActivities;

  factory StudentDashboardData.fromJson(Map<String, dynamic> json) {
    final schedList = (json['todaySchedules'] as List<dynamic>?) ?? const [];
    final sessList = (json['activeSessions'] as List<dynamic>?) ?? const [];
    final actList = (json['recentActivities'] as List<dynamic>?) ?? const [];
    return StudentDashboardData(
      student: DashboardStudentSummary.fromJson(
        (json['student'] as Map<String, dynamic>?) ?? const {},
      ),
      unreadNotifications: (json['unreadNotifications'] as num?)?.toInt() ?? 0,
      todayDate: (json['todayDate'] as String?) ?? '-',
      todayDayName: (json['todayDayName'] as String?) ?? '-',
      todayStatus: DashboardTodayStatus.fromJson(
        (json['todayStatus'] as Map<String, dynamic>?) ?? const {},
      ),
      summary: DashboardStatsSummary.fromJson(
        (json['summary'] as Map<String, dynamic>?) ?? const {},
      ),
      todaySchedules: schedList
          .whereType<Map<String, dynamic>>()
          .map(ScheduleItem.fromJson)
          .toList(),
      activeSessions: sessList
          .whereType<Map<String, dynamic>>()
          .map(ActiveAttendanceSession.fromJson)
          .toList(),
      recentActivities: actList
          .whereType<Map<String, dynamic>>()
          .map(AttendanceHistoryItem.fromJson)
          .toList(),
    );
  }
}
